/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CpuClass } from '@snapflow/api-client';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';

export const CPU_CLASS_OPTIONS = [
	{ label: 'Shared', value: CpuClass.Shared },
	{ label: 'Dedicated', value: CpuClass.Dedicated },
] as const satisfies readonly ChipOption[];

export const CPU_CLASS_HINTS: Readonly<Record<CpuClass, string>> = {
	[CpuClass.Shared]:
		'Always gets a quarter of each vCPU and uses more when the machine has room. Costs a quarter of the CPU price.',
	[CpuClass.Dedicated]:
		'Runs on cores nothing else uses, at the full CPU price.',
};

const CPU_CLASSES: ReadonlySet<string> = new Set(Object.values(CpuClass));

export function isCpuClass(value: string): value is CpuClass {
	return CPU_CLASSES.has(value);
}

export function vcpuLabel(vcpus: number, cpuClass: CpuClass): string {
	return cpuClass === CpuClass.Shared
		? `${vcpus} shared vCPU`
		: `${vcpus} vCPU`;
}
