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
import { Injectable } from '@nestjs/common';
import { MINUTES_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { ORGANIZATION_ARCHIVE_INTERVAL_MINUTES } from '@snapflow/schemas/sandbox/constants/sandbox.constants';
import {
	UNEXPECTED_TERMINATION_REASONS,
	WorkloadTerminationReason,
} from '@snapflow/schemas/workload/enums/workload-termination-reason.enum';
import { MachineState } from '../../machine/enums/machine-state.enum';
import { ORGANIZATION_LIMIT_DEFAULTS } from '../../organization/constants/organization-limits.constants';
import { OrganizationStorageCapService } from '../../organization/services/organization-storage-cap.service';
import { BackupState } from '../../volume/enums/backup-state.enum';
import {
	ARCHIVE_AFTER_MACHINE_OFFLINE_MINUTES,
	WORKLOAD_WORKER_LIMITS,
} from '../../workload/constants/workload.constants';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import {
	archivePolicy,
	WorkloadIdlePolicyManager,
} from '../../workload/managers/workload-idle-policy.manager';
import {
	deletePolicy,
	stopPolicy,
} from '../../workload/utils/state/workload-stop-policy.util';
import {
	AUTO_ARCHIVE_CANDIDATES_SQL,
	AUTO_DELETE_CANDIDATES_SQL,
	AUTO_STOP_CANDIDATES_SQL,
	OFFLINE_MACHINE_EPHEMERAL_DELETE_CANDIDATES_SQL,
} from '../queries/sandbox-lifecycle-policy.query';
import {
	DELETE_ON_STOP_INTERVAL_MINUTES,
	deletesImmediatelyOnStop,
} from '../utils/runtime/ephemeral.util';

interface AutoStopCandidate {
	id: string;
	autoDeleteInterval: number;
}

@Injectable()
export class SandboxIdlePolicyManager {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly workloadPolicies: WorkloadIdlePolicyManager,
		private readonly storageCap: OrganizationStorageCapService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async autostopCheck(): Promise<void> {
		await this.workloadPolicies.applyLifecyclePolicy<AutoStopCandidate>(
			AUTO_STOP_CANDIDATES_SQL,
			[
				MachineState.READY,
				WorkloadState.STARTED,
				WorkloadDesiredState.STARTED,
				WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
			],
			(workload, candidate) =>
				deletesImmediatelyOnStop(candidate)
					? deletePolicy(workload)
					: stopPolicy()
		);
	}

	@CreateRequestContext()
	async autoArchiveCheck(): Promise<void> {
		const organizationsAtCap = await this.storageCap.organizationsAtCap();
		await this.workloadPolicies.applyLifecyclePolicy(
			AUTO_ARCHIVE_CANDIDATES_SQL,
			[
				WorkloadState.STOPPED,
				WorkloadDesiredState.STOPPED,
				BackupState.COMPLETED,
				MachineState.READY,
				organizationsAtCap,
				ORGANIZATION_ARCHIVE_INTERVAL_MINUTES,
				ORGANIZATION_LIMIT_DEFAULTS.archiveAfterStoppedDays,
				MINUTES_PER_DAY,
				WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
			],
			archivePolicy
		);
	}

	@CreateRequestContext()
	async offlineMachineEphemeralDeleteCheck(): Promise<void> {
		await this.workloadPolicies.applyLifecyclePolicy(
			OFFLINE_MACHINE_EPHEMERAL_DELETE_CANDIDATES_SQL,
			[
				WorkloadState.MACHINE_UNAVAILABLE,
				DELETE_ON_STOP_INTERVAL_MINUTES,
				ARCHIVE_AFTER_MACHINE_OFFLINE_MINUTES,
				WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
			],
			deletePolicy
		);
	}

	@CreateRequestContext()
	async autoDeleteCheck(): Promise<void> {
		await this.workloadPolicies.applyLifecyclePolicy(
			AUTO_DELETE_CANDIDATES_SQL,
			[
				WorkloadState.STOPPED,
				WorkloadDesiredState.STOPPED,
				MachineState.READY,
				WorkloadState.ARCHIVED,
				WorkloadDesiredState.ARCHIVED,
				[
					...UNEXPECTED_TERMINATION_REASONS,
					WorkloadTerminationReason.FORCE_STOPPED,
				],
				DELETE_ON_STOP_INTERVAL_MINUTES,
				WORKLOAD_WORKER_LIMITS.lifecycleBatchSize,
			],
			deletePolicy
		);
	}
}
