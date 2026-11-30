/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MINUTES_PER_DAY } from '../../common/constants/time.constants';
import { LogExecution } from '../../common/decorators/log-execution.decorator';
import { TrackJobExecution } from '../../common/decorators/track-job-execution.decorator';
import { mapSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { TrackedJobs } from '../../common/utils/concurrency/tracked-jobs.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { CommittedEventPublisher } from '../../infra/database/services/committed-event-publisher.service';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { OrganizationStorageCapService } from '../../organization/services/organization-storage-cap.service';
import { SettingsService } from '../../settings/services/settings.service';
import { BackupState } from '../../volume/enums/backup-state.enum';
import {
	MACHINE_UNAVAILABLE_GRACE_MINUTES,
	ORGANIZATION_ARCHIVE_INTERVAL_MINUTES,
	SANDBOX_WORKER_LIMITS,
} from '../constants/sandbox.constants';
import { SandboxEvents } from '../constants/sandbox-events.constants';
import { START_ORIGIN_DESIRED_STATES } from '../constants/sandbox-state-machine.constants';
import { Sandbox } from '../entities/sandbox.entity';
import { SandboxDesiredState } from '../enums/sandbox-desired-state.enum';
import { SandboxState } from '../enums/sandbox-state.enum';
import { SandboxArchivedEvent } from '../events/sandbox-archived.event';
import { SandboxDestroyedEvent } from '../events/sandbox-destroyed.event';
import { SandboxStoppedEvent } from '../events/sandbox-stopped.event';
import {
	AUTO_ARCHIVE_CANDIDATES_SQL,
	AUTO_DELETE_CANDIDATES_SQL,
	AUTO_STOP_CANDIDATES_SQL,
	OFFLINE_MACHINE_ARCHIVE_CANDIDATES_SQL,
	OFFLINE_MACHINE_EPHEMERAL_DELETE_CANDIDATES_SQL,
	OFFLINE_MACHINE_UNAVAILABLE_CANDIDATES_SQL,
	PREEMPTION_CANDIDATES_SQL,
} from '../queries/sandbox-lifecycle-policy.query';
import { SandboxRepository } from '../repositories/sandbox.repository';
import { SandboxStartWaitService } from '../services/lifecycle/sandbox-start-wait.service';
import { hydrateSandboxes } from '../utils/hydrate-sandboxes.util';
import { getStateChangeLockKey } from '../utils/lock-key.util';
import {
	DELETE_ON_STOP_INTERVAL_MINUTES,
	deletesImmediatelyOnStop,
} from '../utils/runtime/ephemeral.util';

const LIFECYCLE_WORKER_LOCK_TTL_SECONDS = 60;
const SANDBOX_LOCK_TTL_SECONDS = 30;
const SANDBOX_ID_ORDER = { id: 'ASC' } as const;

interface LifecyclePolicyChange {
	updateData: Partial<Sandbox>;
	publish?: (events: CommittedEventPublisher, updated: Sandbox) => void;
}

function publishStopped(
	events: CommittedEventPublisher,
	updated: Sandbox
): void {
	events.publish(SandboxEvents.STOPPED, new SandboxStoppedEvent(updated));
}

function stopOrDeletePolicy(sandbox: Sandbox): LifecyclePolicyChange {
	return deletesImmediatelyOnStop(sandbox)
		? deletePolicy(sandbox)
		: {
				updateData: {
					pending: true,
					desiredState: SandboxDesiredState.STOPPED,
				},
				publish: publishStopped,
			};
}

function fundsStopPolicy(sandbox: Sandbox): LifecyclePolicyChange {
	const policy = stopOrDeletePolicy(sandbox);
	return deletesImmediatelyOnStop(sandbox) ||
		sandbox.desiredState !== SandboxDesiredState.STARTED
		? policy
		: {
				...policy,
				updateData: { ...policy.updateData, fundsStoppedAt: new Date() },
			};
}

function machineUnavailablePolicy(): LifecyclePolicyChange {
	return { updateData: { state: SandboxState.MACHINE_UNAVAILABLE } };
}

function archivePolicy(): LifecyclePolicyChange {
	return {
		updateData: { desiredState: SandboxDesiredState.ARCHIVED },
		publish: (events, updated) =>
			events.publish(SandboxEvents.ARCHIVED, new SandboxArchivedEvent(updated)),
	};
}

function deletePolicy(sandbox: Sandbox): LifecyclePolicyChange {
	return {
		updateData: Sandbox.getSoftDeleteUpdate(sandbox),
		publish: (events, updated) =>
			events.publish(
				SandboxEvents.DESTROYED,
				new SandboxDestroyedEvent(updated)
			),
	};
}

@Injectable()
export class SandboxIdlePolicyManager extends TrackedJobs {
	protected readonly logger = new Logger(SandboxIdlePolicyManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly sandboxRepository: SandboxRepository,
		private readonly redisLockProvider: RedisLockProvider,
		private readonly settings: SettingsService,
		private readonly startWaits: SandboxStartWaitService,
		private readonly committedEvents: CommittedEventPublisher,
		private readonly storageCap: OrganizationStorageCapService
	) {
		super();
	}

	get em(): EntityManager {
		return this.entityManager;
	}

	@TrackJobExecution()
	@LogExecution('auto-stop-check')
	@CreateRequestContext()
	async autostopCheck(): Promise<void> {
		await this.applyLifecyclePolicy(
			'auto-stop-check-worker-selected',
			AUTO_STOP_CANDIDATES_SQL,
			[
				MachineState.READY,
				SandboxState.STARTED,
				SandboxDesiredState.STARTED,
				SANDBOX_WORKER_LIMITS.lifecycleBatchSize,
			],
			stopOrDeletePolicy
		);
	}

	@TrackJobExecution()
	@LogExecution('preemption-check')
	@CreateRequestContext()
	async preemptionCheck(): Promise<void> {
		await this.applyLifecyclePolicy(
			'preemption-check-worker-selected',
			PREEMPTION_CANDIDATES_SQL,
			[
				SandboxState.STARTED,
				SandboxDesiredState.STARTED,
				SandboxState.STOPPED,
				SandboxDesiredState.STOPPED,
				SANDBOX_WORKER_LIMITS.lifecycleBatchSize,
			],
			(sandbox) =>
				sandbox.state === SandboxState.STARTED
					? stopOrDeletePolicy(sandbox)
					: archivePolicy()
		);
	}

	@TrackJobExecution()
	@LogExecution('auto-archive-check')
	@CreateRequestContext()
	async autoArchiveCheck(): Promise<void> {
		const { archiveAfterStoppedDaysDefault } = await this.settings.get();
		const organizationsAtCap = await this.storageCap.organizationsAtCap();
		await this.applyLifecyclePolicy(
			'auto-archive-check-worker-selected',
			AUTO_ARCHIVE_CANDIDATES_SQL,
			[
				SandboxState.STOPPED,
				SandboxDesiredState.STOPPED,
				organizationsAtCap,
				ORGANIZATION_ARCHIVE_INTERVAL_MINUTES,
				archiveAfterStoppedDaysDefault,
				MINUTES_PER_DAY,
				SANDBOX_WORKER_LIMITS.lifecycleBatchSize,
			],
			archivePolicy
		);
	}

	@TrackJobExecution()
	@LogExecution('offline-machine-archive-check')
	@CreateRequestContext()
	async offlineMachineArchiveCheck(): Promise<void> {
		const { archiveAfterMachineOfflineMinutes } = await this.settings.get();
		await this.applyLifecyclePolicy(
			'offline-machine-unavailable-check-worker-selected',
			OFFLINE_MACHINE_UNAVAILABLE_CANDIDATES_SQL,
			[
				SandboxState.STARTED,
				SandboxDesiredState.STARTED,
				MachineState.READY,
				MACHINE_UNAVAILABLE_GRACE_MINUTES,
				SANDBOX_WORKER_LIMITS.lifecycleBatchSize,
			],
			machineUnavailablePolicy
		);
		await this.applyLifecyclePolicy(
			'offline-machine-ephemeral-delete-check-worker-selected',
			OFFLINE_MACHINE_EPHEMERAL_DELETE_CANDIDATES_SQL,
			[
				SandboxState.MACHINE_UNAVAILABLE,
				DELETE_ON_STOP_INTERVAL_MINUTES,
				archiveAfterMachineOfflineMinutes,
				SANDBOX_WORKER_LIMITS.lifecycleBatchSize,
			],
			deletePolicy
		);
		await this.applyLifecyclePolicy(
			'offline-machine-archive-check-worker-selected',
			OFFLINE_MACHINE_ARCHIVE_CANDIDATES_SQL,
			[
				SandboxState.STOPPED,
				SandboxDesiredState.STOPPED,
				BackupState.COMPLETED,
				archiveAfterMachineOfflineMinutes,
				SANDBOX_WORKER_LIMITS.lifecycleBatchSize,
			],
			archivePolicy
		);
	}

	async stopAndArchiveOrganization(organizationId: string): Promise<void> {
		await this.withdrawStarts(organizationId);
		const sandboxes = await this.entityManager.find(
			Sandbox,
			{
				organizationId,
				pending: false,
				state: { $in: [SandboxState.STARTED, SandboxState.STOPPED] },
				desiredState: { $ne: SandboxDesiredState.DESTROYED },
			},
			{ orderBy: SANDBOX_ID_ORDER }
		);
		await this.applyToAll(sandboxes, (sandbox) =>
			sandbox.state === SandboxState.STARTED
				? fundsStopPolicy(sandbox)
				: archivePolicy()
		);
	}

	async stopApiKeySandboxes(apiKeyId: string): Promise<number> {
		const sandboxes = await this.entityManager.find(
			Sandbox,
			{
				apiKeyId,
				pending: false,
				state: SandboxState.STARTED,
				desiredState: SandboxDesiredState.STARTED,
			},
			{ orderBy: SANDBOX_ID_ORDER }
		);
		return this.applyToAll(sandboxes, stopOrDeletePolicy);
	}

	async deleteArchivedOfOrganization(organizationId: string): Promise<boolean> {
		const archivedFilter = {
			organizationId,
			state: SandboxState.ARCHIVED,
			desiredState: { $ne: SandboxDesiredState.DESTROYED },
		};
		const sandboxes = await this.entityManager.find(
			Sandbox,
			{ ...archivedFilter, pending: false },
			{ orderBy: SANDBOX_ID_ORDER }
		);
		await this.applyToAll(sandboxes, deletePolicy);
		return (await this.entityManager.count(Sandbox, archivedFilter)) === 0;
	}

	@TrackJobExecution()
	@LogExecution('auto-delete-check')
	@CreateRequestContext()
	async autoDeleteCheck(): Promise<void> {
		await this.applyLifecyclePolicy(
			'auto-delete-check-worker-selected',
			AUTO_DELETE_CANDIDATES_SQL,
			[
				MachineState.READY,
				SandboxState.STOPPED,
				SandboxDesiredState.STOPPED,
				DELETE_ON_STOP_INTERVAL_MINUTES,
				SANDBOX_WORKER_LIMITS.lifecycleBatchSize,
			],
			deletePolicy
		);
	}

	private async applyLifecyclePolicy(
		workerLockKey: string,
		selection: string,
		bindings: unknown[],
		policyFor: (sandbox: Sandbox) => LifecyclePolicyChange
	): Promise<void> {
		await this.redisLockProvider.runExclusive(
			workerLockKey,
			LIFECYCLE_WORKER_LOCK_TTL_SECONDS,
			async () => {
				const rows = await this.entityManager.execute<{ id: string }[]>(
					selection,
					bindings
				);
				const sandboxes = await hydrateSandboxes(this.entityManager, rows);
				await this.applyToAll(sandboxes, policyFor);
			}
		);
	}

	private async withdrawStarts(organizationId: string): Promise<void> {
		const sandboxes = await this.entityManager.find(
			Sandbox,
			{
				organizationId,
				pending: true,
				desiredState: SandboxDesiredState.STARTED,
				state: { $in: [...START_ORIGIN_DESIRED_STATES.keys()] },
			},
			{ orderBy: SANDBOX_ID_ORDER }
		);
		await mapSequentially(sandboxes, (sandbox) =>
			this.startWaits.withdraw(sandbox)
		);
	}

	private async applyToAll(
		sandboxes: readonly Sandbox[],
		policyFor: (sandbox: Sandbox) => LifecyclePolicyChange
	): Promise<number> {
		const results = await mapSequentially(sandboxes, (sandbox) =>
			this.applyPolicyToSandbox(sandbox, policyFor(sandbox))
		);
		return results.filter(Boolean).length;
	}

	private async applyPolicyToSandbox(
		sandbox: Sandbox,
		policy: LifecyclePolicyChange
	): Promise<boolean> {
		try {
			const updated = await this.redisLockProvider.runExclusive(
				getStateChangeLockKey(sandbox.id),
				SANDBOX_LOCK_TTL_SECONDS,
				() =>
					this.sandboxRepository.updateWhere(sandbox.id, {
						updateData: policy.updateData,
						whereCondition: { pending: false, state: sandbox.state },
					})
			);
			if (!updated) return false;
			policy.publish?.(this.committedEvents, updated);
			return true;
		} catch (error) {
			this.logger.error(
				`Lifecycle policy failed for sandbox ${sandbox.id}: ${errorMessage(error)}`
			);
			return false;
		}
	}
}
