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
import { Redis } from 'ioredis';
import { apiError } from '../../../common/utils/error/api-error.util';
import { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { inPlaceRecoveryIntent } from '../../../machine/utils/proto/sandbox-runtime-intent.util';
import { OrganizationService } from '../../../organization/services/organization.service';
import { OrganizationLimitsService } from '../../../organization/services/organization-limits.service';
import type { EffectiveOrganizationLimits } from '../../../organization/types/organization-limits.types';
import { sandboxQuotaUsage } from '../../../organization/utils/organization-usage.util';
import { SandboxPlacementResolverService } from '../../../placement/services/sandbox-placement-resolver.service';
import { BackupState } from '../../../volume/enums/backup-state.enum';
import { isApiRecoverableError } from '../../constants/errors-for-recovery.constants';
import { SandboxEvents } from '../../constants/sandbox-events.constants';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxDesiredState } from '../../enums/sandbox-desired-state.enum';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';
import { SandboxState } from '../../enums/sandbox-state.enum';
import { SandboxStartedEvent } from '../../events/sandbox-started.event';
import { StateChangeInProgressException } from '../../exceptions/state-change-in-progress.exception';
import { SandboxRepository } from '../../repositories/sandbox.repository';
import { getStateChangeLockKey } from '../../utils/lock-key.util';
import { isEphemeral } from '../../utils/runtime/ephemeral.util';
import { SandboxService } from '../sandbox/sandbox.service';
import { SandboxQuotaService } from '../sandbox/sandbox-quota.service';

const RECOVER_LOCK_TTL_SECONDS = 60;
const RECOVER_FROM_BACKUP_COOLDOWN_SECONDS = 60 * 60;
const RECOVER_FROM_BACKUP_COOLDOWN_MARKER = '1';

function recoverFromBackupCooldownKey(sandboxId: string): string {
	return `sandbox:recover-from-backup:${sandboxId}`;
}

@Injectable()
export class SandboxRecoveryService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxService: SandboxService,
		private readonly sandboxRepository: SandboxRepository,
		private readonly organizationLimitsService: OrganizationLimitsService,
		private readonly organizations: OrganizationService,
		private readonly placements: SandboxPlacementResolverService,
		private readonly quota: SandboxQuotaService,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly committedEvents: CommittedEventPublisher,
		@InjectRedis() private readonly redis: Redis
	) {}

	async recover(
		sandboxIdOrName: string,
		organizationId: string,
		skipStart = false
	): Promise<Sandbox> {
		const sandbox = await this.sandboxService.findOneByIdOrName(
			sandboxIdOrName,
			organizationId
		);

		if (!sandbox.recoverable) {
			throw new BadRequestException(
				apiError(
					SandboxErrorCode.STATE_INVALID,
					'This sandbox cannot be recovered. Delete it and create a new one.'
				)
			);
		}

		const ownMachinesOnly = await this.placements.runsOnOwnMachines(sandbox);

		const recovered = await this.redisLockProvider.runExclusive(
			getStateChangeLockKey(sandbox.id),
			RECOVER_LOCK_TTL_SECONDS,
			async () => {
				if (sandbox.state !== SandboxState.ERROR) {
					throw new BadRequestException(
						apiError(
							SandboxErrorCode.STATE_INVALID,
							'Only a sandbox in an error state can be recovered. No recovery is needed.'
						)
					);
				}

				await this.organizations.assertActive(organizationId);
				const organizationLimits =
					await this.organizationLimitsService.get(organizationId);

				if (
					isApiRecoverableError(sandbox.errorReason) &&
					sandbox.backupState === BackupState.COMPLETED &&
					sandbox.backupSnapshot &&
					sandbox.backupRegistryId
				) {
					return await this.recoverFromBackup(
						sandbox,
						organizationLimits,
						ownMachinesOnly
					);
				}

				return await this.recoverInPlace(
					sandbox,
					organizationLimits,
					ownMachinesOnly,
					skipStart
				);
			}
		);
		if (!recovered) throw new StateChangeInProgressException();
		return recovered;
	}

	private async recoverFromBackup(
		sandbox: Sandbox,
		organizationLimits: EffectiveOrganizationLimits,
		ownMachinesOnly: boolean
	): Promise<Sandbox> {
		const cooldownKey = recoverFromBackupCooldownKey(sandbox.id);
		if (await this.redis.get(cooldownKey)) {
			throw new ConflictException(
				apiError(
					SandboxErrorCode.RECOVERY_TOO_SOON,
					'This sandbox was recovered recently. Wait a few minutes, then try again.'
				)
			);
		}

		const updatedSandbox = await this.entityManager.transactional(
			async (manager) => {
				await this.quota.validateOrganizationQuotas(manager, {
					organizationLimits,
					sandboxClass: sandbox.sandboxClass,
					usage: sandboxQuotaUsage(sandbox),
					ephemeral: isEphemeral(sandbox),
					ownMachinesOnly,
					excludeSandboxId: sandbox.id,
				});
				return this.sandboxRepository.updateWhere(sandbox.id, {
					updateData: {
						state: SandboxState.ARCHIVED,
						desiredState: SandboxDesiredState.STARTED,
						errorReason: null,
						recoverable: false,
						...(sandbox.machineId && { prevMachineId: sandbox.machineId }),
					},
					whereCondition: {
						recoverable: true,
						pending: false,
						state: SandboxState.ERROR,
					},
				});
			}
		);

		await this.redis.set(
			cooldownKey,
			RECOVER_FROM_BACKUP_COOLDOWN_MARKER,
			'EX',
			RECOVER_FROM_BACKUP_COOLDOWN_SECONDS
		);

		this.committedEvents.publish(
			SandboxEvents.STARTED,
			new SandboxStartedEvent(updatedSandbox)
		);

		return updatedSandbox;
	}

	private async recoverInPlace(
		sandbox: Sandbox,
		organizationLimits: EffectiveOrganizationLimits,
		ownMachinesOnly: boolean,
		skipStart: boolean
	): Promise<Sandbox> {
		if (!sandbox.machineId || sandbox.runtimeLifecycle === null) {
			throw new NotFoundException(
				apiError(
					SandboxErrorCode.NOT_PLACED,
					`Sandbox ${sandbox.id} is not placed on a machine. Start the sandbox, then try again.`
				)
			);
		}
		const willStart = !skipStart;

		const machineId = sandbox.machineId;
		return this.entityManager.transactional(async (manager) => {
			await this.quota.validateOrganizationQuotas(manager, {
				organizationLimits,
				sandboxClass: sandbox.sandboxClass,
				usage: {
					cpu: willStart ? sandbox.cpu : 0,
					memory: willStart ? sandbox.mem : 0,
					disk: sandbox.disk,
					gpu: willStart ? sandbox.gpu : 0,
				},
				ephemeral: isEphemeral(sandbox),
				ownMachinesOnly,
				excludeSandboxId: sandbox.id,
			});
			return this.sandboxRepository.updateWhere(sandbox.id, {
				updateData: {
					desiredState: skipStart
						? SandboxDesiredState.STOPPED
						: SandboxDesiredState.STARTED,
				},
				whereCondition: {
					state: SandboxState.ERROR,
					machineId,
					specGeneration: sandbox.specGeneration,
				},
				runtimeIntent: inPlaceRecoveryIntent(sandbox),
			});
		});
	}
}
