/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type Template,
	type TemplateEnumOption,
	TemplateGpuMode,
	type TemplateInputValues,
	type TemplateResourceRequirements,
	type TemplateResources,
} from '@snapflow/api-client';
import { TEMPLATE_NO_GPU } from '@snapflow/schemas/template/constants/template.constants';
import { TEMPLATE_INPUT_KIND } from '@snapflow/schemas/template/enums/template-input-kind.enum';

const SUMMARY_SEPARATOR = ' · ';

export const TEMPLATE_RESOURCE_KEYS = ['cpu', 'memoryGiB', 'diskGiB'] as const;

export type TemplateResourceKey = (typeof TEMPLATE_RESOURCE_KEYS)[number];

export const TEMPLATE_RESOURCE_LABEL = {
	cpu: 'CPU',
	memoryGiB: 'Memory',
	diskGiB: 'Disk',
} as const satisfies Record<TemplateResourceKey, string>;

export const TEMPLATE_RESOURCE_UNIT = {
	cpu: 'vCPU',
	memoryGiB: 'GiB',
	diskGiB: 'GiB',
} as const satisfies Record<TemplateResourceKey, string>;

export type TemplateResourceFloors = Record<TemplateResourceKey, number>;

export function templateResourceSummary(resources: TemplateResources): string {
	const parts = [
		`${resources.cpu.recommended} vCPU`,
		`${resources.memoryGiB.recommended} GiB`,
	];
	if (resources.gpu !== TEMPLATE_NO_GPU) {
		parts.push(
			resources.gpu.mode === TemplateGpuMode.Required
				? `GPU ${resources.gpu.minimumMemoryGiB} GiB`
				: 'GPU optional'
		);
	}
	return parts.join(SUMMARY_SEPARATOR);
}

export function enumOptionRequirementText(
	requires: TemplateResourceRequirements | undefined
): string | undefined {
	if (!requires) return undefined;
	const parts = [
		requires.gpuMemoryGiB === undefined
			? null
			: `GPU with ${requires.gpuMemoryGiB} GiB`,
		requires.memoryGiB === undefined
			? null
			: `${requires.memoryGiB} GiB memory`,
		requires.diskGiB === undefined ? null : `${requires.diskGiB} GiB disk`,
	].filter((part) => part !== null);
	return parts.length > 0 ? `Needs ${parts.join(', ')}` : undefined;
}

function selectedOptions(
	template: Pick<Template, 'inputs'>,
	values: TemplateInputValues
): TemplateEnumOption[] {
	return template.inputs.flatMap((input) => {
		if (input.kind !== TEMPLATE_INPUT_KIND.ENUM) return [];
		const value = values[input.name] ?? input.default;
		const option = input.options.find((entry) => entry.value === value);
		return option ? [option] : [];
	});
}

export function templateResourceFloors(
	template: Pick<Template, 'inputs' | 'resources'>,
	values: TemplateInputValues
): TemplateResourceFloors {
	const options = selectedOptions(template, values);
	const largest = (
		minimum: number,
		requirement: keyof TemplateResourceRequirements
	) =>
		Math.max(
			minimum,
			...options.map((option) => option.requires?.[requirement] ?? 0)
		);
	return {
		cpu: template.resources.cpu.minimum,
		memoryGiB: largest(template.resources.memoryGiB.minimum, 'memoryGiB'),
		diskGiB: largest(template.resources.diskGiB.minimum, 'diskGiB'),
	};
}
