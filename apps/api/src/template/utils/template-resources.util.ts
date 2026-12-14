/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TEMPLATE_NO_GPU } from '@snapflow/schemas/template/constants/template.constants';
import { TEMPLATE_GPU_MODE } from '@snapflow/schemas/template/enums/template-gpu-mode.enum';
import { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import type {
	TemplateInputValues,
	TemplateResourceOverrides,
} from '@snapflow/schemas/template/schemas/template-requests.schema';
import type { TemplateResourceRequirements } from '@snapflow/schemas/template/schemas/template-resources.schema';
import { templateInputDefaults } from '@snapflow/schemas/template/utils/build-input-values-schema.util';
import { TEMPLATE_GPU_COUNT } from '../constants/template.constants';
import { TemplateErrorCode } from '../enums/template-error-code.enum';
import { TemplateUnprocessableException } from '../exceptions/template-unprocessable.exception';

type ResourceRange = TemplateManifest['resources']['cpu'];

export interface TemplateEffectiveResources {
	readonly cpu: number;
	readonly memoryGiB: number;
	readonly diskGiB: number;
	readonly gpu: number;
	readonly minimumGpuMemoryGiB?: number;
}

export function templateInputValuesWithDefaults(
	manifest: Pick<TemplateManifest, 'inputs'>,
	values: TemplateInputValues = {}
): TemplateInputValues {
	return { ...templateInputDefaults(manifest), ...values };
}

function selectedRequirements(
	manifest: Pick<TemplateManifest, 'inputs'>,
	values: TemplateInputValues
): TemplateResourceRequirements[] {
	return manifest.inputs.flatMap((input) => {
		if (input.kind !== TEMPLATE_INPUT_KIND.ENUM) return [];
		const selected = values[input.name] ?? input.default;
		const option = input.options.find(({ value }) => value === selected);
		return option?.requires ? [option.requires] : [];
	});
}

function largestRequirement(
	requirements: readonly TemplateResourceRequirements[],
	key: keyof TemplateResourceRequirements
): number | undefined {
	const amounts = requirements.flatMap((requirement) => {
		const amount = requirement[key];
		return amount === undefined ? [] : [amount];
	});
	return amounts.length === 0 ? undefined : Math.max(...amounts);
}

function resolveAmount(
	label: string,
	range: ResourceRange,
	requirement: number | undefined,
	override: number | undefined
): number {
	const floor = floorOf(range, requirement);
	if (override === undefined) return Math.max(range.recommended, floor);
	if (override < floor) {
		throw new TemplateUnprocessableException(
			TemplateErrorCode.RESOURCES_INVALID,
			`${label} must be at least ${floor} for this template and the selected options.`
		);
	}
	return override;
}

function gpuResources(
	manifest: Pick<TemplateManifest, 'resources'>,
	requirement: number | undefined
): Pick<TemplateEffectiveResources, 'gpu' | 'minimumGpuMemoryGiB'> {
	const { gpu } = manifest.resources;
	if (gpu === TEMPLATE_NO_GPU) return { gpu: 0 };
	if (gpu.mode === TEMPLATE_GPU_MODE.OPTIONAL && requirement === undefined) {
		return { gpu: 0 };
	}
	return {
		gpu: TEMPLATE_GPU_COUNT,
		minimumGpuMemoryGiB: Math.max(
			gpu.minimumMemoryGiB,
			requirement ?? gpu.minimumMemoryGiB
		),
	};
}

export function effectiveTemplateResources(
	manifest: Pick<TemplateManifest, 'inputs' | 'resources'>,
	values: TemplateInputValues,
	overrides: TemplateResourceOverrides = {}
): TemplateEffectiveResources {
	const requirements = selectedRequirements(manifest, values);
	const { resources } = manifest;
	return {
		cpu: resolveAmount('cpu', resources.cpu, undefined, overrides.cpu),
		memoryGiB: resolveAmount(
			'memoryGiB',
			resources.memoryGiB,
			largestRequirement(requirements, 'memoryGiB'),
			overrides.memoryGiB
		),
		diskGiB: resolveAmount(
			'diskGiB',
			resources.diskGiB,
			largestRequirement(requirements, 'diskGiB'),
			overrides.diskGiB
		),
		...gpuResources(manifest, largestRequirement(requirements, 'gpuMemoryGiB')),
	};
}

export type TemplateResourceAmounts = Pick<
	TemplateEffectiveResources,
	'cpu' | 'memoryGiB' | 'diskGiB'
>;

function floorOf(
	range: ResourceRange,
	requirement: number | undefined
): number {
	return Math.max(range.minimum, requirement ?? range.minimum);
}

export function respecifiedTemplateResources(
	manifest: Pick<TemplateManifest, 'inputs' | 'resources'>,
	values: TemplateInputValues,
	current: TemplateResourceAmounts
): TemplateEffectiveResources {
	const requirements = selectedRequirements(manifest, values);
	const { resources } = manifest;
	return {
		cpu: Math.max(current.cpu, floorOf(resources.cpu, undefined)),
		memoryGiB: Math.max(
			current.memoryGiB,
			floorOf(
				resources.memoryGiB,
				largestRequirement(requirements, 'memoryGiB')
			)
		),
		diskGiB: Math.max(
			current.diskGiB,
			floorOf(resources.diskGiB, largestRequirement(requirements, 'diskGiB'))
		),
		...gpuResources(manifest, largestRequirement(requirements, 'gpuMemoryGiB')),
	};
}
