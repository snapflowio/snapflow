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

import type {
	Continent,
	CreateSandbox,
	CreateSnapshot,
	GpuType,
	ListSandboxesData,
	PlacementRequest,
	StartSandbox,
	StopSandboxData,
	WorkloadVolume,
} from '@snapflow/api-client';
import type { Image } from '../image/image';

export const CODE_TOOLBOX_LANGUAGE_LABEL = 'code-toolbox-language';

export type VolumeMount = WorkloadVolume;

export enum CodeLanguage {
	PYTHON = 'python',
	TYPESCRIPT = 'typescript',
	JAVASCRIPT = 'javascript',
}

type SandboxResourceFields = Pick<
	CreateSandbox,
	'cpu' | 'cpuClass' | 'memory' | 'disk' | 'gpu'
>;

export type Resources = SandboxResourceFields & {
	gpuType?: GpuType | NonNullable<CreateSandbox['gpuType']>;
};

export type SnapshotResources = SandboxResourceFields & { gpuType?: never };

export type SnapshotBuildResources = Pick<
	CreateSnapshot,
	'cpu' | 'memory' | 'disk' | 'gpu'
> & { gpuType?: GpuType };

export type CountryCode = string;

export type LocationCode = Continent | CountryCode;

type PlacementFields = Omit<PlacementRequest, 'kind'>;

type PinnedOnlyField = 'machineId' | 'expectedPriceCardId' | 'wholeMachine';

type FlexibleOnlyField =
	| 'category'
	| 'locations'
	| 'minimumTier'
	| 'interruptible'
	| 'allowContainerIsolation';

type WholeMachineOnlyField = 'maxHourlyPriceMicroUsd';

export type PinnedPlacement = Omit<
	PlacementFields,
	FlexibleOnlyField | WholeMachineOnlyField | 'wholeMachine'
> &
	Required<Pick<PlacementFields, 'machineId'>> &
	(
		| { wholeMachine?: false; maxHourlyPriceMicroUsd?: never }
		| (Pick<PlacementFields, WholeMachineOnlyField> & { wholeMachine: true })
	);

export type FlexiblePlacement = Omit<
	PlacementFields,
	PinnedOnlyField | 'locations'
> & {
	machineId?: never;
	wholeMachine?: never;
	locations?: LocationCode[];
};

export type Placement = PinnedPlacement | FlexiblePlacement;

export type QuoteSandboxParams = {
	placement?: Placement;
	snapshot?: string;
	resources?: Resources;
	capabilities?: CreateSandbox['capabilities'];
};

export type CreateSandboxBaseParams = Partial<Pick<CreateSandbox, 'mode'>> &
	Pick<
		CreateSandbox,
		| 'name'
		| 'environmentId'
		| 'joinEnvironmentNetwork'
		| 'user'
		| 'labels'
		| 'secretEnv'
		| 'autoStopInterval'
		| 'autoArchiveInterval'
		| 'autoDeleteInterval'
		| 'volumes'
		| 'networkBlockAll'
		| 'networkAllowList'
		| 'domainAllowList'
		| 'egressBandwidthBps'
		| 'capabilities'
		| 'workload'
	> & {
		placement?: Placement;
		language?: CodeLanguage | string;
		envVars?: CreateSandbox['env'];
	};

export type CreateSandboxFromImageParams = CreateSandboxBaseParams & {
	image: string | Image;
	resources?: Resources;
};

export type CreateSandboxFromSnapshotParams = CreateSandboxBaseParams & {
	snapshot?: string;
	resources?: SnapshotResources;
};

export interface CreateSandboxOptions {
	idempotencyKey?: string;
	onBuildLogs?: (line: string) => void;
	timeout?: number;
	signal?: AbortSignal;
}

export type CreateSandboxParams =
	| CreateSandboxFromSnapshotParams
	| CreateSandboxFromImageParams;

export type StartSandboxOptions = StartSandbox & {
	timeout?: number;
	signal?: AbortSignal;
};

type StopSandboxQuery = NonNullable<StopSandboxData['query']>;

export type StopSandboxOptions = Pick<
	StopSandboxQuery,
	'gracePeriodSeconds'
> & {
	force?: boolean;
	timeout?: number;
	signal?: AbortSignal;
};

type ListSandboxesFilters = NonNullable<ListSandboxesData['query']>;

export type ListSandboxesQuery = Omit<
	ListSandboxesFilters,
	'cursor' | 'labels'
> & {
	labels?: Record<string, string>;
};
