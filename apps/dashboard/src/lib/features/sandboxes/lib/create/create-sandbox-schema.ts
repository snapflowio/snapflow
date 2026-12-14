/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	GpuType,
	MachineCategory,
	MachineTier,
	type OrganizationLimits,
	PlacementKind,
	SandboxCapability,
	SandboxMode,
} from '@snapflow/api-client';
import { PLACEMENT_LOCATION_LIMIT } from '@snapflow/schemas/location/constants/location.constants';
import {
	MAXIMUM_EGRESS_BANDWIDTH_BPS,
	MINIMUM_EGRESS_BANDWIDTH_BPS,
} from '@snapflow/schemas/sandbox/constants/network.constants';
import * as z from 'zod';
import {
	filledRows,
	keyValueRowsSchema,
} from '#lib/components/form/key-value-rows.ts';
import { intervalText } from '#lib/features/sandboxes/lib/create/create-sandbox-options.ts';
import {
	domainAllowListSchema,
	NETWORK_BLOCK_ALL_CONFLICT_MESSAGE,
	networkAllowListSchema,
	splitAllowList,
} from '#lib/features/sandboxes/lib/sandbox-network-policy.ts';
import { containerImageReferenceSchema } from '#lib/features/snapshots/lib/container-image-reference.ts';
import {
	DEFAULT_CPU,
	DEFAULT_MEMORY_GIB,
	DEFAULT_STORAGE_GIB,
} from '#lib/features/snapshots/lib/create-snapshot-form.ts';
import { wholeNumberText } from '#lib/utils/format.ts';
import { usdInputToMicroUsd } from '#lib/utils/usd.ts';

const ABSOLUTE_PATH_PREFIX = '/';
const SANDBOX_NAME_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9._-]*$/;
const IMMEDIATE_AUTO_DELETE_INTERVAL = 0;
export const SOURCE = {
	IMAGE: 'image',
	SNAPSHOT: 'snapshot',
} as const;

const MINIMUM_SANDBOX_RESOURCE = 1;

export type SandboxResourceLimits = Pick<
	OrganizationLimits,
	'maxCpuPerSandbox' | 'maxDiskPerSandbox' | 'maxMemoryPerSandbox'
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

const createSandboxFieldsSchema = (limits: SandboxResourceLimits) =>
	z.object({
		autoArchiveInterval: intervalText({ label: 'archive', optional: true }),
		autoDeleteInterval: intervalText({
			label: 'deletion',
			optional: true,
			allowUnset: true,
		}),
		autoStopInterval: intervalText({ label: 'stop', optional: true }),
		capabilities: z.array(z.enum(SandboxCapability)),
		cpu: sandboxResourceText('CPU', limits.maxCpuPerSandbox, true),
		disk: sandboxResourceText('Storage', limits.maxDiskPerSandbox, true),
		domainAllowList: domainAllowListSchema,
		egressBandwidthBps: boundedInteger(
			'Egress bandwidth',
			MINIMUM_EGRESS_BANDWIDTH_BPS,
			MAXIMUM_EGRESS_BANDWIDTH_BPS,
			true
		),
		environment: variableRows,
		gpu: z.boolean(),
		gpuType: z.union([z.literal(''), z.enum(GpuType)]),
		image: z.string(),
		labels: labelRows,
		machineId: z.string(),
		maxHourlyPriceUsd: z
			.string()
			.refine(
				(value) => value.trim() === '' || usdInputToMicroUsd(value) !== null,
				'Enter a USD amount with at most six decimal places'
			),
		memory: sandboxResourceText('Memory', limits.maxMemoryPerSandbox, true),
		minimumTier: z.union([z.literal(''), z.enum(MachineTier)]),
		mode: z.enum([SandboxMode.Ephemeral, SandboxMode.Standard]),
		name: z
			.string()
			.refine(
				(value) => value.trim() === '' || SANDBOX_NAME_PATTERN.test(value),
				'Use letters, digits, dots, underscores, and dashes'
			),
		networkAllowList: networkAllowListSchema,
		networkBlockAll: z.boolean(),
		placementCategory: z.union([z.literal(''), z.enum(MachineCategory)]),
		placementKind: z.enum(PlacementKind),
		locations: z.array(z.string()).max(PLACEMENT_LOCATION_LIMIT),
		ownMachinesOnly: z.boolean(),
		interruptible: z.boolean(),
		secretBindings: variableRows,
		snapshot: z.string(),
		source: z.enum([SOURCE.SNAPSHOT, SOURCE.IMAGE]),
		volumeMounts: volumeMountRows,
		wholeMachine: z.boolean(),
	});

export type CreateSandboxValues = z.infer<
	ReturnType<typeof createSandboxFieldsSchema>
>;
type SandboxFieldPath = keyof CreateSandboxValues;

function addFieldIssue(
	context: z.RefinementCtx,
	path: SandboxFieldPath,
	message: string
): void {
	context.addIssue({ code: 'custom', path: [path], message });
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
	const configuredAutoDelete = value.autoDeleteInterval.trim();
	if (configuredAutoDelete === '') return;
	const ephemeral = value.mode === SandboxMode.Ephemeral;
	const immediate =
		Number(configuredAutoDelete) === IMMEDIATE_AUTO_DELETE_INTERVAL;
	if (ephemeral === immediate) return;
	addFieldIssue(
		context,
		'autoDeleteInterval',
		ephemeral
			? 'Ephemeral sandboxes are deleted immediately when stopped'
			: 'Select ephemeral mode to delete immediately when stopped'
	);
}

function refinePlacement(
	value: CreateSandboxValues,
	context: z.RefinementCtx
): void {
	if (value.placementKind === PlacementKind.Pinned && !value.machineId.trim()) {
		addFieldIssue(context, 'machineId', 'Select a machine');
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
	context: z.RefinementCtx
): void {
	if (value.source !== SOURCE.IMAGE) return;
	const imageResult = containerImageReferenceSchema.safeParse(value.image);
	for (const issue of imageResult.error?.issues ?? []) {
		addFieldIssue(context, 'image', issue.message);
	}
	if (value.gpu && !value.gpuType) {
		addFieldIssue(context, 'gpuType', 'Select a GPU type');
	}
}

const CREATE_SANDBOX_REFINEMENTS = [
	refineSecretBindings,
	refineAutoDelete,
	refinePlacement,
	refineNetworkPolicy,
	refineImageSource,
];

export const createSandboxSchema = (
	limits: Parameters<typeof createSandboxFieldsSchema>[0]
) =>
	createSandboxFieldsSchema(limits).superRefine((value, context) => {
		for (const refine of CREATE_SANDBOX_REFINEMENTS) refine(value, context);
	});

export function createDefaultValues(
	pinnedMachineId: string | null,
	snapshot: string | null = null
): CreateSandboxValues {
	return {
		autoArchiveInterval: '',
		autoDeleteInterval: '',
		autoStopInterval: '',
		capabilities: [],
		cpu: String(DEFAULT_CPU),
		disk: String(DEFAULT_STORAGE_GIB),
		domainAllowList: '',
		egressBandwidthBps: '',
		environment: [],
		gpu: false,
		gpuType: '',
		image: '',
		labels: [],
		machineId: pinnedMachineId ?? '',
		maxHourlyPriceUsd: '',
		memory: String(DEFAULT_MEMORY_GIB),
		minimumTier: '',
		mode: SandboxMode.Ephemeral,
		name: '',
		networkAllowList: '',
		networkBlockAll: false,
		placementCategory: '',
		placementKind: pinnedMachineId
			? PlacementKind.Pinned
			: PlacementKind.Flexible,
		locations: [],
		ownMachinesOnly: false,
		interruptible: false,
		secretBindings: [],
		snapshot: snapshot ?? '',
		source: SOURCE.SNAPSHOT,
		volumeMounts: [],
		wholeMachine: false,
	};
}
