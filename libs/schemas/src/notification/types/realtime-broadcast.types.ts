/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import type { DeploymentStatus } from '../../deployment/enums/deployment-status.enum';
import type { LogSourceKind } from '../../log/enums/log-source-kind.enum';
import type { REALTIME_TOPIC } from '../constants/realtime.constants';

export interface StateChange<State> {
	oldState: State;
	newState: State;
}

export interface SandboxReference {
	sandboxId: string;
}

export interface SnapshotReference {
	snapshotId: string;
}

export interface LogSourceReference {
	sourceKind: LogSourceKind;
	sourceId: string;
	serviceId: string | null;
	sandboxId: string | null;
}

export interface ProjectReference {
	projectId: string;
}

export interface EnvironmentReference extends ProjectReference {
	environmentId: string;
}

export interface ServiceReference {
	serviceId: string;
	environmentId: string;
}

export interface DeploymentReference {
	deploymentId: string;
	serviceId: string | null;
	previewDeploymentId: string | null;
	status: DeploymentStatus;
}

interface RealtimeModels {
	sandboxState: string;
	sandboxDesiredState: string;
	snapshotState: string;
	fundingNotice: object;
}

export interface RealtimeBroadcastData<Models extends RealtimeModels> {
	[REALTIME_TOPIC.DEPLOYMENT_CREATED]: DeploymentReference;
	[REALTIME_TOPIC.DEPLOYMENT_UPDATED]: DeploymentReference;
	[REALTIME_TOPIC.DEPLOYMENT_REMOVED]: DeploymentReference;
	[REALTIME_TOPIC.LOG_APPENDED]: LogSourceReference;
	[REALTIME_TOPIC.PROJECT_CREATED]: ProjectReference;
	[REALTIME_TOPIC.PROJECT_UPDATED]: ProjectReference;
	[REALTIME_TOPIC.PROJECT_REMOVED]: ProjectReference;
	[REALTIME_TOPIC.ENVIRONMENT_CREATED]: EnvironmentReference;
	[REALTIME_TOPIC.ENVIRONMENT_UPDATED]: EnvironmentReference;
	[REALTIME_TOPIC.ENVIRONMENT_REMOVED]: EnvironmentReference;
	[REALTIME_TOPIC.SERVICE_CREATED]: ServiceReference;
	[REALTIME_TOPIC.SERVICE_UPDATED]: ServiceReference;
	[REALTIME_TOPIC.SERVICE_REMOVED]: ServiceReference;
	[REALTIME_TOPIC.SANDBOX_CREATED]: SandboxReference;
	[REALTIME_TOPIC.SANDBOX_ENVIRONMENT_UPDATED]: SandboxReference;
	[REALTIME_TOPIC.SANDBOX_STATE_UPDATED]: SandboxReference &
		StateChange<Models['sandboxState']>;
	[REALTIME_TOPIC.SANDBOX_DESIRED_STATE_UPDATED]: SandboxReference & {
		oldDesiredState: Models['sandboxDesiredState'];
		newDesiredState: Models['sandboxDesiredState'];
	};
	[REALTIME_TOPIC.SANDBOX_PRICE_INCREASE_SCHEDULED]: SandboxReference;
	[REALTIME_TOPIC.FUNDING_NOTICE]: {
		noticeId: string;
		observedAt: string;
	} & Models['fundingNotice'];
	[REALTIME_TOPIC.SNAPSHOT_CREATED]: SnapshotReference;
	[REALTIME_TOPIC.SNAPSHOT_STATE_UPDATED]: SnapshotReference &
		StateChange<Models['snapshotState']>;
	[REALTIME_TOPIC.SNAPSHOT_REMOVED]: SnapshotReference;
}
