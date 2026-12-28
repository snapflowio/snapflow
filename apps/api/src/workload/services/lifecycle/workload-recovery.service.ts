/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { Redis } from 'ioredis';
import { countLabel } from '../../../common/utils/count-label.util';
import { apiError } from '../../../common/utils/error/api-error.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationLimitsService } from '../../../organization/services/organization-limits.service';
import { WorkloadPlacementControlService } from '../../../placement/services/workload-placement-control.service';
import { WorkloadPlacementResolverService } from '../../../placement/services/workload-placement-resolver.service';
import { Workload } from '../../entities/workload.entity';
import { WorkloadDesiredState } from '../../enums/workload-desired-state.enum';
import { WorkloadErrorCode } from '../../enums/workload-error-code.enum';
import { WorkloadState } from '../../enums/workload-state.enum';
import { StateChangeInProgressException } from '../../exceptions/state-change-in-progress.exception';
import { WorkloadRepository } from '../../repositories/workload.repository';
import type { StartAdmission } from '../../types/start-admission.types';
import { getStateChangeLockKey } from '../../utils/lock-key.util';
import { isEphemeral } from '../../utils/runtime/ephemeral.util';
import { inPlaceRecoveryIntent } from '../../utils/runtime/workload-runtime-intent.util';
import { hasRecoverableBackup } from '../../utils/state/workload-invariants.util';
import { WorkloadAdmissionService } from '../admission/workload-admission.service';
import { WorkloadQuotaService } from '../runtime/workload-quota.service';
import { WorkloadLifecycleService } from './workload-lifecycle.service';

const RECOVER_LOCK_TTL_SECONDS = 60;
const RECOVER_FROM_BACKUP_COOLDOWN_SECONDS = 60 * 60;
const RECOVER_FROM_BACKUP_COOLDOWN_MARKER = '1';

function recoverFromBackupCooldownKey(workloadId: string): string {
	return `sandbox:recover-from-backup:${workloadId}`;
}

@Injectable()
export class WorkloadRecoveryService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadRepository: WorkloadRepository,
		private readonly organizationLimitsService: OrganizationLimitsService,
		private readonly organizations: OrganizationService,
		private readonly placements: WorkloadPlacementResolverService,
		private readonly placementControl: WorkloadPlacementControlService,
		private readonly admission: WorkloadAdmissionService,
		private readonly lifecycle: WorkloadLifecycleService,
		private readonly quota: WorkloadQuotaService,
		private readonly redisLockProvider: RedisLockProvider,
		@InjectRedis() private readonly redis: Redis
	) {}

	async recover(
		workload: Workload,
		admit: StartAdmission,
		skipStart = false
	): Promise<Workload> {
		const recovered = await this.redisLockProvider.runExclusive(
			getStateChangeLockKey(workload.id),
			RECOVER_LOCK_TTL_SECONDS,
			async () => {
				if (workload.state !== WorkloadState.ERROR) {
					throw new BadRequestException(
						apiError(
							WorkloadErrorCode.STATE_INVALID,
							'Only a sandbox in an error state can be recovered. No recovery is needed.'
						)
					);
				}
				if (!workload.recoverable) {
					throw new BadRequestException(
						apiError(
							WorkloadErrorCode.STATE_INVALID,
							'This sandbox cannot be recovered. Delete it and create a new one.'
						)
					);
				}

				await this.organizations.assertActive(workload.organizationId);
				if (hasRecoverableBackup(workload)) {
					return await this.recoverFromBackup(workload, admit, skipStart);
				}

				return await this.recoverInPlace(workload, admit, skipStart);
			}
		);
		if (!recovered) throw new StateChangeInProgressException();
		return recovered;
	}

	private async recoverFromBackup(
		workload: Workload,
		admit: StartAdmission,
		skipStart: boolean
	): Promise<Workload> {
		const cooldownKey = recoverFromBackupCooldownKey(workload.id);
		const cooldownSeconds = await this.redis.ttl(cooldownKey);
		if (cooldownSeconds > 0) {
			const minutes = Math.ceil(cooldownSeconds / SECONDS_PER_MINUTE);
			throw new ConflictException(
				apiError(
					WorkloadErrorCode.RECOVERY_TOO_SOON,
					`This sandbox was recovered recently. Try again in ${countLabel(minutes, 'minute')}.`
				)
			);
		}

		const recovered = skipStart
			? await this.keepArchived(workload)
			: await this.lifecycle.startFromBackup(workload, admit);

		await this.redis.set(
			cooldownKey,
			RECOVER_FROM_BACKUP_COOLDOWN_MARKER,
			'EX',
			RECOVER_FROM_BACKUP_COOLDOWN_SECONDS
		);
		return recovered;
	}

	private keepArchived(workload: Workload): Promise<Workload> {
		return this.workloadRepository.updateWhere(workload.id, {
			updateData: {
				state: WorkloadState.ARCHIVED,
				desiredState: WorkloadDesiredState.ARCHIVED,
				errorReason: null,
				recoverable: false,
				...(workload.machineId && { prevMachineId: workload.machineId }),
			},
			whereCondition: {
				recoverable: true,
				pending: false,
				state: WorkloadState.ERROR,
			},
		});
	}

	private async recoverInPlace(
		workload: Workload,
		admit: StartAdmission,
		skipStart: boolean
	): Promise<Workload> {
		if (!workload.machineId || workload.runtimeLifecycle === null) {
			throw new NotFoundException(
				apiError(
					WorkloadErrorCode.NOT_PLACED,
					'This sandbox is not on a machine, so it cannot be recovered. Delete it and create a new one.'
				)
			);
		}
		const { machineId } = workload;
		const willStart = !skipStart;
		if (willStart) {
			await this.admission.assertStartPayable(workload);
			await this.placementControl.assertStartAffordable(workload);
		}
		const organizationLimits = await this.organizationLimitsService.get(
			workload.organizationId
		);

		return this.entityManager.transactional(async (manager) => {
			if (willStart) await admit(manager);
			await this.quota.validateOrganizationQuotas(manager, {
				organizationLimits,
				usage: {
					cpu: willStart ? workload.cpu : 0,
					memory: willStart ? workload.mem : 0,
					disk: workload.disk,
					gpu: willStart ? workload.gpu : 0,
				},
				ephemeral: isEphemeral(workload),
				excludeWorkloadIds: [workload.id],
			});
			return this.workloadRepository.updateWhere(workload.id, {
				updateData: {
					desiredState: skipStart
						? WorkloadDesiredState.STOPPED
						: WorkloadDesiredState.STARTED,
				},
				whereCondition: {
					state: WorkloadState.ERROR,
					machineId,
					specGeneration: workload.specGeneration,
				},
				runtimeIntent: inPlaceRecoveryIntent(workload),
			});
		});
	}
}
