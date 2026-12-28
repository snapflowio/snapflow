/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CpuClass,
	GuestCapability,
	MachineCategory,
	type OrganizationLimits,
	PlacementKind,
	type Snapshot,
	WorkloadMode,
} from '@snapflow/api-client';
import { displayName } from '@snapflow/schemas/common/fields/string.field';
import { pinnedImageReferenceField } from '@snapflow/schemas/registry/fields/image-reference.field';
import {
	MAXIMUM_EGRESS_BANDWIDTH_BPS,
	MINIMUM_EGRESS_BANDWIDTH_BPS,
} from '@snapflow/schemas/workload/constants/network.constants';
import {
	DEFAULT_WORKLOAD_CPU,
	DEFAULT_WORKLOAD_DISK_GIB,
	DEFAULT_WORKLOAD_MEMORY_GIB,
} from '@snapflow/schemas/workload/constants/workload.constants';
import { splitAllowList } from '@snapflow/schemas/workload/utils/allow-list.util';
import * as z from 'zod';
import {
	filledRows,
	keyValueRowsSchema,
} from '#lib/components/form/key-value-rows.ts';
import { intervalText } from '#lib/features/sandboxes/lib/create/create-sandbox-options.ts';
import {
	ENVIRONMENT_REQUIRED_MESSAGE,
	joinsEnvironmentNetwork,
	missesEnvironment,
	type SandboxEnvironmentValues,
	sandboxEnvironmentFields,
} from '#lib/features/sandboxes/lib/sandbox-environment.ts';
import {
	domainAllowListSchema,
	NETWORK_BLOCK_ALL_CONFLICT_MESSAGE,
	networkAllowListSchema,
} from '#lib/features/sandboxes/lib/sandbox-network-policy.ts';
import { ANY_GPU_MODEL } from '#lib/features/workloads/lib/gpu.ts';
import {
	INVALID_PRICE_MESSAGE,
	isMaxHourlyPrice,
	MACHINE_REQUIRED_MESSAGE,
	placementPreferenceFields,
	placementPreferenceValues,
} from '#lib/features/workloads/lib/placement-form.ts';
import { toOptionalNumber, wholeNumberText } from '#lib/utils/format.ts';

const ABSOLUTE_PATH_PREFIX = '/';
const IMMEDIATE_AUTO_DELETE_INTERVAL = 0;
export const SOURCE = {
	IMAGE: 'image',
	SNAPSHOT: 'snapshot',
} as const;

const MINIMUM_SANDBOX_RESOURCE = 1;

export type SandboxResourceLimits = Pick<
	OrganizationLimits,
	'maxCpuPerWorkload' | 'maxDiskPerWorkload' | 'maxMemoryPerWorkload'
>;

const boundedInteger = (
	label: string,
	minimum: number,
	maximum: number,
	optional: boolean
) =>
	wholeNumberText({
		minimum,
		maximum,
		optional,
		message: `${label} must be a whole number from ${minimum} to ${maximum}`,
	});

export const sandboxResourceText = (
	label: string,
	maximum = Number.MAX_SAFE_INTEGER,
	optional = false
) => boundedInteger(label, MINIMUM_SANDBOX_RESOURCE, maximum, optional);

const variableRows = keyValueRowsSchema('variable');
const labelRows = keyValueRowsSchema('label');

const volumeMountRows = keyValueRowsSchema('volume').superRefine(
	(rows, context) => {
		const mountPaths = new Set<string>();
		for (const [index, row] of filledRows(rows).entries()) {
			const mountPath = row.value.trim();
			if (!mountPath.startsWith(ABSOLUTE_PATH_PREFIX)) {
				context.addIssue({
					code: 'custom',
					message: `Row ${index + 1} needs an absolute mount path`,
				});
				continue;
			}
			if (mountPath.endsWith(ABSOLUTE_PATH_PREFIX)) {
				context.addIssue({
					code: 'custom',
					message: `Row ${index + 1} needs a mount path that does not end with a slash`,
				});
				continue;
			}
			if (mountPaths.has(mountPath)) {
				context.addIssue({
					code: 'custom',
					message: `Duplicate mount path: ${mountPath}`,
				});
			}
			mountPaths.add(mountPath);
		}
	}
);

const autoDeleteIntervalText = intervalText({
	label: 'deletion',
	optional: true,
	allowUnset: true,
});

const createSandboxFieldsSchema = z.object({
	...placementPreferenceFields,
	maxHourlyPriceUsd: z.string(),
	...sandboxEnvironmentFields,
	autoArchiveInterval: intervalText({ label: 'archive', optional: true }),
	autoDeleteInterval: z.string(),
	autoStopInterval: intervalText({ label: 'stop', optional: true }),
	capabilities: z.array(z.enum(GuestCapability)),
	cpu: z.string(),
	cpuClass: z.enum(CpuClass),
	diskGiB: z.string(),
	domainAllowList: domainAllowListSchema,
	egressBandwidthBps: boundedInteger(
		'Egress bandwidth',
		MINIMUM_EGRESS_BANDWIDTH_BPS,
		MAXIMUM_EGRESS_BANDWIDTH_BPS,
		true
	),
	environment: variableRows,
	gpu: z.boolean(),
	gpuType: z.string(),
	image: z.string(),
	labels: labelRows,
	machineId: z.string(),
	memoryGiB: z.string(),
	mode: z.enum([WorkloadMode.Ephemeral, WorkloadMode.Standard]),
	name: displayName,
	networkAllowList: networkAllowListSchema,
	networkBlockAll: z.boolean(),
	placementCategory: z.union([z.literal(''), z.enum(MachineCategory)]),
	placementKind: z.enum(PlacementKind),
	secretBindings: variableRows,
	snapshot: z.string(),
	source: z.enum([SOURCE.SNAPSHOT, SOURCE.IMAGE]),
	volumeMounts: volumeMountRows,
	wholeMachine: z.boolean(),
});

export type CreateSandboxValues = z.infer<typeof createSandboxFieldsSchema>;
type SandboxFieldPath = keyof CreateSandboxValues;

function addFieldIssue(
	context: z.RefinementCtx,
	path: SandboxFieldPath,
	message: string
): void {
	context.addIssue({ code: 'custom', path: [path], message });
}

function addTextIssues(
	context: z.RefinementCtx,
	path: SandboxFieldPath,
	schema: z.ZodType<string, string>,
	text: string
): void {
	for (const issue of schema.safeParse(text).error?.issues ?? []) {
		addFieldIssue(context, path, issue.message);
	}
}

function refineSecretBindings(
	value: CreateSandboxValues,
	context: z.RefinementCtx
): void {
	const environmentNames = new Set(
		filledRows(value.environment).map((row) => row.key.trim())
	);
	for (const [index, row] of filledRows(value.secretBindings).entries()) {
		const name = row.key.trim();
		if (environmentNames.has(name)) {
			addFieldIssue(
				context,
				'secretBindings',
				`Row ${index + 1} duplicates environment variable ${name}`
			);
		}
	}
}

function refineAutoDelete(
	value: CreateSandboxValues,
	context: z.RefinementCtx
): void {
	if (value.mode === WorkloadMode.Ephemeral) return;
	const interval = value.autoDeleteInterval;
	addTextIssues(
		context,
		'autoDeleteInterval',
		autoDeleteIntervalText,
		interval
	);
	if (toOptionalNumber(interval) !== IMMEDIATE_AUTO_DELETE_INTERVAL) return;
	addFieldIssue(
		context,
		'autoDeleteInterval',
		'Select the temporary type to delete the sandbox as soon as it stops'
	);
}

function refinePlacement(
	value: CreateSandboxValues,
	context: z.RefinementCtx
): void {
	if (joinsEnvironmentNetwork(value)) return;
	const pinned = value.placementKind === PlacementKind.Pinned;
	if (pinned && !value.machineId.trim()) {
		addFieldIssue(context, 'machineId', MACHINE_REQUIRED_MESSAGE);
	}
	if (pinned && !value.wholeMachine) return;
	if (!isMaxHourlyPrice(value.maxHourlyPriceUsd)) {
		addFieldIssue(context, 'maxHourlyPriceUsd', INVALID_PRICE_MESSAGE);
	}
}

function refineEnvironment(
	value: CreateSandboxValues,
	context: z.RefinementCtx
): void {
	if (missesEnvironment(value)) {
		addFieldIssue(context, 'environmentId', ENVIRONMENT_REQUIRED_MESSAGE);
	}
}

function refineNetworkPolicy(
	value: CreateSandboxValues,
	context: z.RefinementCtx
): void {
	if (!value.networkBlockAll) return;
	for (const path of ['networkAllowList', 'domainAllowList'] as const) {
		if (splitAllowList(value[path]).length > 0) {
			addFieldIssue(context, path, NETWORK_BLOCK_ALL_CONFLICT_MESSAGE);
		}
	}
}

function refineImageSource(
	value: CreateSandboxValues,
	context: z.RefinementCtx,
	limits: SandboxResourceLimits
): void {
	if (value.source !== SOURCE.IMAGE) return;
	addTextIssues(context, 'image', pinnedImageReferenceField, value.image);
	addTextIssues(
		context,
		'cpu',
		sandboxResourceText('CPU', limits.maxCpuPerWorkload, true),
		value.cpu
	);
	addTextIssues(
		context,
		'memoryGiB',
		sandboxResourceText('Memory', limits.maxMemoryPerWorkload, true),
		value.memoryGiB
	);
	addTextIssues(
		context,
		'diskGiB',
		sandboxResourceText('Disk', limits.maxDiskPerWorkload, true),
		value.diskGiB
	);
}

const CREATE_SANDBOX_REFINEMENTS = [
	refineSecretBindings,
	refineAutoDelete,
	refinePlacement,
	refineEnvironment,
	refineNetworkPolicy,
	refineImageSource,
];

export const createSandboxSchema = (limits: SandboxResourceLimits) =>
	createSandboxFieldsSchema.superRefine((value, context) => {
		for (const refine of CREATE_SANDBOX_REFINEMENTS) {
			refine(value, context, limits);
		}
	});

export type SandboxEnvironmentPreset = Pick<
	SandboxEnvironmentValues,
	'environmentId' | 'projectId'
>;

export function createDefaultValues(
	pinnedMachineId: string | null,
	snapshot: Pick<Snapshot, 'name' | 'gpu'> | null,
	environment: SandboxEnvironmentPreset | null
): CreateSandboxValues {
	return {
		...placementPreferenceValues(null),
		interruptible: (snapshot?.gpu ?? 0) > 0,
		projectId: environment?.projectId ?? '',
		environmentId: environment?.environmentId ?? '',
		joinEnvironmentNetwork: false,
		autoArchiveInterval: '',
		autoDeleteInterval: '',
		autoStopInterval: '',
		capabilities: [],
		cpu: String(DEFAULT_WORKLOAD_CPU),
		cpuClass: CpuClass.Dedicated,
		diskGiB: String(DEFAULT_WORKLOAD_DISK_GIB),
		domainAllowList: '',
		egressBandwidthBps: '',
		environment: [],
		gpu: false,
		gpuType: ANY_GPU_MODEL,
		image: '',
		labels: [],
		machineId: pinnedMachineId ?? '',
		memoryGiB: String(DEFAULT_WORKLOAD_MEMORY_GIB),
		mode: WorkloadMode.Ephemeral,
		name: '',
		networkAllowList: '',
		networkBlockAll: false,
		placementCategory: '',
		placementKind: pinnedMachineId
			? PlacementKind.Pinned
			: PlacementKind.Flexible,
		secretBindings: [],
		snapshot: snapshot?.name ?? '',
		source: SOURCE.SNAPSHOT,
		volumeMounts: [],
		wholeMachine: false,
	};
}
