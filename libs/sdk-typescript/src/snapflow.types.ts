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
	SandboxPlacementRequest,
	SandboxVolume,
} from '@snapflow/api-client';
import type { Image } from './image.js';

export const CODE_TOOLBOX_LANGUAGE_LABEL = 'code-toolbox-language';

export type VolumeMount = SandboxVolume;

export interface SnapflowConfig {
	apiKey?: string;
	apiUrl?: string;
}

export enum CodeLanguage {
	PYTHON = 'python',
	TYPESCRIPT = 'typescript',
	JAVASCRIPT = 'javascript',
}

type ResourceSizes = Pick<CreateSandbox, 'cpu' | 'memory' | 'disk' | 'gpu'>;

export type Resources = ResourceSizes & {
	gpuType?: GpuType | NonNullable<CreateSandbox['gpuType']>;
};

export type SnapshotResources = ResourceSizes & { gpuType?: never };

export type SnapshotBuildResources = Pick<
	CreateSnapshot,
	'cpu' | 'memory' | 'disk' | 'gpu'
> & { gpuType?: GpuType };

export type CountryCode = string;

export type LocationCode = Continent | CountryCode;

type PlacementFields = Omit<SandboxPlacementRequest, 'kind'>;

type PinnedOnlyField = 'machineId' | 'expectedPriceCardId' | 'wholeMachine';

type FlexibleOnlyField =
	| 'category'
	| 'locations'
	| 'ownMachinesOnly'
	| 'minimumTier'
	| 'interruptible';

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
};

export type CreateSandboxBaseParams = Partial<Pick<CreateSandbox, 'mode'>> &
	Pick<
		CreateSandbox,
		| 'name'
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
		| 'linkedSandbox'
		| 'voucherSigning'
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

export type CreateSandboxOptions = {
	idempotencyKey?: string;
	onSnapshotCreateLogs?: (chunk: string) => void;
	timeout?: number;
	signal?: AbortSignal;
};
