/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ForeignKeyConstraintViolationException,
	LockMode,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { isUniqueViolation } from '../../common/utils/error/database-error.util';
import { errorConstraint } from '../../common/utils/error/error.util';
import { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Job } from '../../machine-job/entities/job.entity';
import { JobProjectionStatus } from '../../machine-job/enums/job-projection-status.enum';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { MachineListing } from '../../marketplace/entities/machine-listing.entity';
import { ListingState } from '../../marketplace/enums/listing-state.enum';
import { enqueueVolumeMachineRetiredNotice } from '../../notification/utils/notice-outbox.util';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
import { SandboxState } from '../../sandbox/enums/sandbox-state.enum';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeState } from '../../volume/enums/volume-state.enum';
import {
	retiredVolumeOrganizationIds,
	retiringVolumeCounts,
} from '../../volume/queries/volume-retirement.query';
import {
	MACHINE_DECOMMISSIONED_JOB_FAILURE,
	MACHINE_IDENTITY_REVOKED_REASON,
} from '../constants/machine.constants';
import type { MachineUpdateStatusDto } from '../dto/machine-update-status.dto';
import {
	MACHINE_NAME_UNIQUE_CONSTRAINT,
	Machine,
} from '../entities/machine.entity';
import { MachineSession } from '../entities/machine-session.entity';
import { MachineApiErrorCode } from '../enums/machine-api-error-code.enum';
import { MachineState } from '../enums/machine-state.enum';
import { MachineUpdatePhase } from '../enums/machine-update-phase.enum';
import { MachineNotFoundException } from '../exceptions/machine-not-found.exception';
import { activeSandboxCounts } from '../queries/machine-active-sandbox-count.query';
import type { CreateMachineInput } from '../types/machine.types';
import {
	isMachineDraining,
	wakeSettlementOnDrainingChange,
} from '../utils/machine-draining.util';
import { lockMachineForUpdate } from '../utils/machine-lock.util';
import { releasesUpdateSlot } from '../utils/updates/machine-update-slot.util';
import { MachineEdgeFenceService } from './connection/machine-edge-fence.service';

@Injectable()
export class MachineAdministrationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly edgeFence: MachineEdgeFenceService,
		private readonly wakes: ControlWakeService
	) {}

	async create(
		createMachineDto: CreateMachineInput,
		manager?: EntityManager
	): Promise<Machine> {
		const machine = new Machine({
			organizationId: createMachineDto.organizationId,
			name: createMachineDto.name,
			appVersion: createMachineDto.appVersion,
		});

		try {
			const entityManager = manager ?? this.entityManager;
			entityManager.persist(machine);
			await entityManager.flush();
			return machine;
		} catch (error) {
			if (isUniqueViolation(error)) {
				if (errorConstraint(error) === MACHINE_NAME_UNIQUE_CONSTRAINT) {
					throw new ConflictException(
						apiError(
							MachineApiErrorCode.NAME_TAKEN,
							`A machine named ${createMachineDto.name} already exists in this organization. Choose another name.`
						)
					);
				}
				throw new ConflictException(
					apiError(
						MachineApiErrorCode.IDENTITY_REGISTERED,
						'This machine is already registered. Use the existing machine instead.'
					)
				);
			}
			throw error;
		}
	}

	async revokeIdentity(id: string): Promise<void> {
		await this.entityManager.transactional((manager) =>
			this.revokeLocked(manager, id, MachineState.DISABLED)
		);
	}

	private async revokeLocked(
		manager: EntityManager,
		id: string,
		state: MachineState
	): Promise<void> {
		const machine = await lockMachineForUpdate(manager, id);
		if (!machine) throw new MachineNotFoundException(id);
		const finalState =
			machine.state === MachineState.DECOMMISSIONED ? machine.state : state;
		if (
			machine.identityPublicKey === null &&
			machine.identityKeyId === null &&
			machine.state === finalState &&
			machine.readinessReason === MACHINE_IDENTITY_REVOKED_REASON
		) {
			return;
		}
		const now = await databaseNow(manager);
		machine.identityPublicKey = null;
		machine.identityKeyId = null;
		machine.identityKeyRegisteredAt = null;
		machine.unschedulable = true;
		machine.draining = true;
		machine.state = finalState;
		machine.readinessReason = MACHINE_IDENTITY_REVOKED_REASON;
		machine.sshHostPublicKey = null;
		machine.serviceHealth = null;
		machine.runtimeCapabilities = null;
		machine.updateStatus = null;
		machine.lastChecked = null;
		machine.sessionGeneration += 1;
		machine.sessionExpiresAt = null;
		await manager.nativeUpdate(
			MachineSession,
			{ machineId: id, revokedAt: null },
			{ revokedAt: now, updatedAt: now }
		);
		await this.edgeFence.republish(manager, id, now);
	}

	private updateLocked(
		id: string,
		update: (machine: Machine) => void
	): Promise<Machine> {
		return this.entityManager.transactional(async (manager) => {
			const machine = await lockMachineForUpdate(manager, id);
			if (!machine) throw new MachineNotFoundException(id);
			const wasDraining = isMachineDraining(machine);
			update(machine);
			wakeSettlementOnDrainingChange(this.wakes, manager, machine, wasDraining);
			return machine;
		});
	}

	async remove(id: string): Promise<void> {
		try {
			await this.entityManager.transactional(async (manager) => {
				const machine = await lockMachineForUpdate(manager, id);
				if (!machine) throw new MachineNotFoundException();
				if (!machine.unschedulable) {
					throw new BadRequestException(
						apiError(
							MachineApiErrorCode.DELETE_BLOCKED,
							'The machine still accepts sandboxes. Mark it unschedulable, then delete it.'
						)
					);
				}
				const sandbox = await manager.findOne(
					Sandbox,
					{
						machineId: id,
						state: { $nin: [SandboxState.ARCHIVED, SandboxState.DESTROYED] },
					},
					{ fields: ['id'], disableIdentityMap: true }
				);
				if (sandbox) {
					throw new BadRequestException(
						apiError(
							MachineApiErrorCode.DELETE_BLOCKED,
							'The machine still has sandboxes. Move or delete them, then delete the machine.'
						)
					);
				}
				const volumes = await manager.count(Volume, {
					homeMachineId: id,
					state: { $ne: VolumeState.DELETED },
				});
				if (volumes > 0) {
					throw new ConflictException(
						apiError(
							MachineApiErrorCode.DELETE_BLOCKED,
							`Volumes are still stored on this machine (${volumes}). Decommission it instead; Snapflow takes a final backup of each volume before it retires the machine.`
						)
					);
				}
				await manager.nativeDelete(Machine, { id });
			});
		} catch (error) {
			if (error instanceof ForeignKeyConstraintViolationException) {
				throw new BadRequestException(
					apiError(
						MachineApiErrorCode.DELETE_BLOCKED,
						'The machine has billing history and cannot be deleted. Decommission it instead.'
					)
				);
			}
			throw error;
		}
	}

	updateSchedulingStatus(id: string, unschedulable: boolean): Promise<Machine> {
		return this.updateLocked(id, (machine) => {
			machine.unschedulable = unschedulable;
		});
	}

	updateDrainingStatus(id: string, draining: boolean): Promise<Machine> {
		return this.updateLocked(id, (machine) => {
			machine.draining = draining;
			if (!draining) machine.withdrawnAt = null;
		});
	}

	async withdraw(id: string): Promise<Machine> {
		return this.entityManager.transactional(async (manager) => {
			const machine = await lockMachineForUpdate(manager, id);
			if (!machine) throw new MachineNotFoundException();
			const wasDraining = isMachineDraining(machine);
			machine.unschedulable = true;
			machine.draining = true;
			wakeSettlementOnDrainingChange(this.wakes, manager, machine, wasDraining);
			machine.withdrawnAt ??= await databaseNow(manager);
			machine.listedSince = null;
			const listing = await manager.findOne(
				MachineListing,
				{ machineId: id, state: ListingState.LISTED },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (listing) listing.state = ListingState.PAUSED;
			return machine;
		});
	}

	requestUpdateDrain(id: string): Promise<Machine> {
		return this.updateLocked(id, (machine) => {
			machine.unschedulable = true;
			machine.draining = true;
		});
	}

	reportUpdateStatus(
		id: string,
		status: MachineUpdateStatusDto
	): Promise<Machine> {
		return this.updateLocked(id, (machine) => {
			const abandonedDrain =
				status.phase === MachineUpdatePhase.FAILED &&
				machine.updateStatus?.phase === MachineUpdatePhase.DRAINING &&
				machine.withdrawnAt === null;
			machine.updateStatus = status;
			if (releasesUpdateSlot(status.phase)) machine.updateSlotGrantedAt = null;
			if (abandonedDrain) {
				machine.unschedulable = false;
				machine.draining = false;
			}
		});
	}

	async decommission(id: string): Promise<boolean> {
		return this.entityManager.transactional(async (manager) => {
			const machine = await lockMachineForUpdate(manager, id);
			if (!machine) throw new MachineNotFoundException(id);
			if (
				machine.withdrawnAt === null ||
				machine.state === MachineState.DECOMMISSIONED ||
				((await activeSandboxCounts(manager, [id])).get(id) ?? 0) > 0 ||
				((await retiringVolumeCounts(manager, [id])).get(id) ?? 0) > 0
			) {
				return false;
			}
			await this.revokeLocked(manager, id, MachineState.DECOMMISSIONED);
			const now = await databaseNow(manager);
			await manager.nativeUpdate(
				Job,
				{ machineId: id, completedAt: null },
				{
					status: JobStatus.FAILED,
					completedAt: now,
					errorMessage: MACHINE_DECOMMISSIONED_JOB_FAILURE,
					leaseToken: null,
					leaseExpiresAt: null,
					leasedBySessionId: null,
					projectionStatus: JobProjectionStatus.PENDING,
					projectionError: null,
					updatedAt: now,
				}
			);
			for (const organizationId of await retiredVolumeOrganizationIds(
				manager,
				id
			)) {
				await enqueueVolumeMachineRetiredNotice(manager, organizationId, id);
			}
			return true;
		});
	}
}
