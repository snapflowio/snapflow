/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext, TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addSeconds } from '../../../common/utils/time.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import { Workload } from '../../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../../workload/entities/workload-placement.entity';
import { GuestCapability } from '../../../workload/enums/guest-capability.enum';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { WorkloadErrorCode } from '../../../workload/enums/workload-error-code.enum';
import { WorkloadPlacementErrorCode } from '../../../workload/enums/workload-placement-error-code.enum';
import { PaymentHoldException } from '../../../workload/exceptions/payment-hold.exception';
import { awaitsPayment } from '../../../workload/utils/state/workload-lifecycle-assertions.util';
import { SYSTEM_EXPOSURE_LEASE } from '../../constants/exposure.constants';
import { type ExposureDto, toExposureDto } from '../../dto/exposure.dto';
import { Exposure } from '../../entities/exposure.entity';
import { ExposureBackend } from '../../entities/exposure-backend.entity';
import { EXPOSURE_BACKEND_STATE } from '../../enums/exposure-backend-state.enum';
import { EXPOSURE_DESIRED_STATE } from '../../enums/exposure-desired-state.enum';
import { EXPOSURE_KIND } from '../../enums/exposure-kind.enum';
import { EXPOSURE_OBSERVED_STATE } from '../../enums/exposure-observed-state.enum';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';
import {
	SYSTEM_EXPOSURE_SERVICE,
	type SystemExposureService,
} from '../../enums/system-exposure-service.enum';
import { findExposureWorkload } from '../../utils/exposure/exposure-workload.util';
import { assertOrganizationExposureRoom } from '../../utils/exposure/organization-exposure-limit.util';
import {
	lockExposures,
	lockExposuresWhere,
} from '../../utils/network-lock.util';
import { systemExposureTargetReference } from '../../utils/system-exposure/system-exposure-target.util';
import { ExposureReconciliationQueueService } from '../exposure/exposure-reconciliation-queue.service';

function assertDesktopCapable(sandbox: Workload): void {
	if (sandbox.capabilities.includes(GuestCapability.DESKTOP)) return;
	throw new ConflictException(
		apiError(
			WorkloadErrorCode.CAPABILITY_UNAVAILABLE,
			'This sandbox was created without the desktop capability, so it has no desktop to open. Create a sandbox with the desktop capability.'
		)
	);
}

@Injectable()
export class SystemExposureLeaseService {
	private readonly logger = new Logger(SystemExposureLeaseService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly exposureQueue: ExposureReconciliationQueueService
	) {}

	async request(
		organizationId: string,
		workloadId: string,
		service: SystemExposureService,
		durationSeconds: number,
		entityManager?: EntityManager
	): Promise<ExposureDto> {
		const reader = entityManager ?? this.entityManager;
		const sandbox = await findExposureWorkload(
			reader,
			organizationId,
			workloadId
		);
		if (service === SYSTEM_EXPOSURE_SERVICE.DESKTOP) {
			assertDesktopCapable(sandbox);
		}
		await this.assertReachable(reader, sandbox);
		const persist = (manager: EntityManager) =>
			this.extend(manager, sandbox, service, durationSeconds);
		return entityManager
			? persist(entityManager)
			: this.entityManager.transactional(persist, {
					propagation: TransactionPropagation.REQUIRED,
				});
	}

	private async assertReachable(
		manager: EntityManager,
		workload: Workload
	): Promise<void> {
		const { desiredState, machineId } = workload;
		if (desiredState !== WorkloadDesiredState.STARTED) {
			throw new ConflictException(
				apiError(
					WorkloadErrorCode.STATE_INVALID,
					'The sandbox is not running. Start it, then try again.'
				)
			);
		}
		if (awaitsPayment(workload)) throw new PaymentHoldException();
		const machine =
			machineId && (await manager.findOne(Machine, { id: machineId }));
		if (machine && machine.state === MachineState.UNRESPONSIVE) {
			throw new ConflictException(
				apiError(
					WorkloadPlacementErrorCode.MACHINE_UNAVAILABLE,
					'The machine of the sandbox is offline, so the sandbox cannot be reached now. Try again when the machine is back online.'
				)
			);
		}
	}

	private async extend(
		manager: EntityManager,
		sandbox: Workload,
		service: SystemExposureService,
		durationSeconds: number
	): Promise<ExposureDto> {
		const [exposure] = await lockExposuresWhere(manager, {
			organizationId: sandbox.organizationId,
			workloadId: sandbox.id,
			kind: EXPOSURE_KIND.SYSTEM,
			systemService: service,
		});
		if (!exposure)
			throw new NotFoundException(
				apiError(
					NetworkingErrorCode.EXPOSURE_NOT_FOUND,
					'The system service of this sandbox was not found. Start the sandbox and try again.'
				)
			);
		if (exposure.desiredState !== EXPOSURE_DESIRED_STATE.ACTIVE) {
			await assertOrganizationExposureRoom(
				manager,
				sandbox.organizationId,
				'SESSIONS'
			);
		}
		const targetReference = systemExposureTargetReference(service, sandbox.id);
		if (service === SYSTEM_EXPOSURE_SERVICE.SSH) {
			await this.assertSshCapable(manager, sandbox);
		}
		const observedAt = await databaseNow(manager);
		const requestedUntil = addSeconds(observedAt, durationSeconds);
		const needsReconciliation =
			exposure.desiredState !== EXPOSURE_DESIRED_STATE.ACTIVE ||
			exposure.targetReference !== targetReference;
		if (needsReconciliation) {
			exposure.desiredState = EXPOSURE_DESIRED_STATE.ACTIVE;
			exposure.observedState = EXPOSURE_OBSERVED_STATE.PENDING;
			exposure.generation += 1;
			exposure.lastError = null;
		}
		exposure.targetReference = targetReference;
		if (
			!exposure.systemRequestedUntil ||
			exposure.systemRequestedUntil < requestedUntil
		) {
			exposure.systemRequestedUntil = requestedUntil;
		}
		if (needsReconciliation) {
			await this.exposureQueue.enqueue(
				manager,
				exposure.id,
				exposure.generation
			);
		} else {
			await this.refreshMaterialization(manager, exposure, observedAt);
		}
		return toExposureDto(exposure);
	}

	private async assertSshCapable(
		manager: EntityManager,
		sandbox: Workload
	): Promise<void> {
		const placement = await manager.findOne(WorkloadPlacement, {
			workloadId: sandbox.id,
			releasedAt: null,
		});
		const machine = placement
			? await manager.findOne(Machine, { id: placement.machineId })
			: null;
		if (!machine?.sshHostPublicKey) {
			throw new ConflictException(
				apiError(
					NetworkingErrorCode.SSH_RELAY_UNSUPPORTED,
					'The machine of this sandbox does not support this connection yet. Try again after the machine updates, or move the sandbox.'
				)
			);
		}
	}

	private async refreshMaterialization(
		manager: EntityManager,
		exposure: Exposure,
		observedAt: Date
	): Promise<void> {
		const liveMaterialization = await manager.findOne(
			ExposureBackend,
			{
				exposureId: exposure.id,
				exposureGeneration: exposure.generation,
				state: {
					$in: [EXPOSURE_BACKEND_STATE.PENDING, EXPOSURE_BACKEND_STATE.ACTIVE],
				},
				leaseExpiresAt: { $gt: observedAt },
			},
			{ fields: ['id'], disableIdentityMap: true }
		);
		if (!liveMaterialization) {
			await this.exposureQueue.enqueue(
				manager,
				exposure.id,
				exposure.generation,
				true
			);
		}
	}

	async coverSession(
		exposureId: string,
		generation: number,
		until: Date
	): Promise<boolean> {
		return this.entityManager.transactional(
			async (manager) => {
				const [exposure] = await lockExposures(manager, [exposureId]);
				if (
					exposure?.kind !== EXPOSURE_KIND.SYSTEM ||
					exposure.generation !== generation ||
					exposure.desiredState !== EXPOSURE_DESIRED_STATE.ACTIVE ||
					!exposure.systemRequestedUntil
				) {
					return false;
				}
				if (exposure.systemRequestedUntil >= until) return true;
				exposure.systemRequestedUntil = until;
				return true;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}

	async expireDue(): Promise<void> {
		await RequestContext.create(this.entityManager, async () => {
			const due = await this.entityManager.find(
				Exposure,
				{
					kind: EXPOSURE_KIND.SYSTEM,
					desiredState: EXPOSURE_DESIRED_STATE.ACTIVE,
					systemRequestedUntil: { $lte: await databaseNow(this.entityManager) },
				},
				{
					orderBy: { systemRequestedUntil: 'ASC' },
					limit: SYSTEM_EXPOSURE_LEASE.expirationBatchSize,
				}
			);
			for (const exposure of due) {
				try {
					await this.expire(exposure.id, exposure.generation);
				} catch (error) {
					this.logger.warn(
						`System exposure ${exposure.id} expiry failed: ${errorMessage(error)}`
					);
				}
			}
		});
	}

	private async expire(exposureId: string, generation: number): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
				const [exposure] = await lockExposures(manager, [exposureId]);
				const observedAt = await databaseNow(manager);
				if (
					!exposure ||
					exposure.generation !== generation ||
					exposure.desiredState !== EXPOSURE_DESIRED_STATE.ACTIVE ||
					!exposure.systemRequestedUntil ||
					exposure.systemRequestedUntil > observedAt
				)
					return;
				exposure.desiredState = EXPOSURE_DESIRED_STATE.DISABLED;
				exposure.observedState = EXPOSURE_OBSERVED_STATE.PENDING;
				exposure.systemRequestedUntil = null;
				exposure.targetReference = null;
				exposure.generation += 1;
				await this.exposureQueue.enqueue(
					manager,
					exposure.id,
					exposure.generation
				);
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
	}
}
