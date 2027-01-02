/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ApiErrorCode,
	type CreateSandbox,
	type PlacementRequest,
} from '@snapflow/api-client';
import {
	type ApiFieldErrorMapping,
	type ApiFieldErrors,
	apiFieldErrors,
} from '#lib/api/errors/api-field-errors.ts';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import { placementError } from '../placement-errors.ts';
import type { CreateSandboxValues } from './create-sandbox-schema.ts';

type CreateSandboxField = keyof CreateSandboxValues;
type CreateSandboxApiProperty =
	| keyof CreateSandbox
	| `placement.${keyof PlacementRequest}`;

const CREATE_SANDBOX_API_FIELDS: Partial<
	Record<CreateSandboxApiProperty, CreateSandboxField>
> = {
	name: 'name',
	environmentId: 'environmentId',
	joinEnvironmentNetwork: 'joinEnvironmentNetwork',
	snapshot: 'snapshot',
	buildInfo: 'image',
	cpu: 'cpu',
	cpuClass: 'cpuClass',
	memory: 'memoryGiB',
	disk: 'diskGiB',
	gpu: 'gpu',
	gpuType: 'gpuType',
	capabilities: 'capabilities',
	mode: 'mode',
	autoStopInterval: 'autoStopInterval',
	autoArchiveInterval: 'autoArchiveInterval',
	autoDeleteInterval: 'autoDeleteInterval',
	networkBlockAll: 'networkBlockAll',
	networkAllowList: 'networkAllowList',
	domainAllowList: 'domainAllowList',
	egressBandwidthBps: 'egressBandwidthBps',
	env: 'environment',
	secretEnv: 'secretBindings',
	volumes: 'volumeMounts',
	labels: 'labels',
	placement: 'placementKind',
	'placement.kind': 'placementKind',
	'placement.machineId': 'machineId',
	'placement.category': 'placementCategory',
	'placement.locations': 'locations',
	'placement.interruptible': 'interruptible',
	'placement.allowContainerIsolation': 'allowContainerIsolation',
	'placement.minimumTier': 'minimumTier',
	'placement.maxHourlyPriceMicroUsd': 'maxHourlyPriceUsd',
};

const CREATE_SANDBOX_ERROR_MAPPING: ApiFieldErrorMapping<CreateSandboxField> = {
	properties: CREATE_SANDBOX_API_FIELDS,
	conflict: 'name',
};

const ENVIRONMENT_ERROR_CODES: ReadonlySet<string | null> = new Set([
	ApiErrorCode.SandboxEnvironmentRequired,
	ApiErrorCode.EnvironmentMachineUnavailable,
	ApiErrorCode.EnvironmentMachineFull,
]);

export function createSandboxFieldErrors(
	error: unknown
): ApiFieldErrors<CreateSandboxField> {
	const { code, message } = SnapflowError.fromUnknown(error);
	if (ENVIRONMENT_ERROR_CODES.has(code)) return { environmentId: message };
	if (placementError(error) !== null) return {};
	return apiFieldErrors(error, CREATE_SANDBOX_ERROR_MAPPING);
}
