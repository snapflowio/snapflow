/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { WorkloadTerminationReason } from '@snapflow/schemas/workload/enums/workload-termination-reason.enum';
import type { BackupState } from '../../volume/enums/backup-state.enum';
import type { WorkloadDesiredState } from '../enums/workload-desired-state.enum';
import type { WorkloadLifecycle } from '../enums/workload-lifecycle.enum';
import type { WorkloadState } from '../enums/workload-state.enum';
import type { RequestedResources } from '../utils/runtime/requested-resources.util';
import type { WorkloadStopIntent } from './workload-stop.types';

export interface WorkloadStateFields {
	id: string;
	state: WorkloadState;
	desiredState: WorkloadDesiredState;
	pending: boolean | undefined;
	machineId: string | null;
	runtimeLifecycle: WorkloadLifecycle | null;
	backupState: BackupState;
	backupSnapshot: string | null;
	backupRegistryId: string | null;
	errorReason: string | null;
	fundsStoppedAt: Date | null;
	terminationReason: WorkloadTerminationReason | null;
	requestedResources: RequestedResources | null;
	stopRequest: WorkloadStopIntent | null;
}

export interface WorkloadInvariantChanges {
	pending?: boolean;
	machineId?: null;
	backupState?: BackupState;
	recoverable?: boolean;
	fundsStoppedAt?: null;
	requestedResources?: null;
	stopRequest?: null;
	runtimeLifecycle?: null;
	runtimeSpec?: null;
	runtimeSpecDigest?: null;
	runtimeDirectives?: null;
	runtimeRegistries?: null;
	env?: Record<string, never>;
	encryptedSecretEnv?: null;
}
