/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CpuClass } from '@snapflow/api-client';
import { vcpuLabel } from '#lib/features/workloads/lib/cpu-class.ts';
import {
	type ComputeShape,
	computeHourMicroUsd,
	type HostRates,
	type MachineSpec,
	machineShape,
	shapeFits,
	sharedCpuRates,
} from './host-rates.ts';

interface ExampleWorkload extends ComputeShape {
	label: string;
	cpuClass?: CpuClass;
}

export const EXAMPLE_WORKLOADS = [
	{
		label: 'Small app',
		cpu: 1,
		cpuClass: CpuClass.Shared,
		memoryGiB: 1,
		gpu: 0,
	},
	{ label: 'Small sandbox', cpu: 2, memoryGiB: 4, gpu: 0 },
	{ label: 'Medium sandbox', cpu: 4, memoryGiB: 8, gpu: 0 },
	{ label: 'Large sandbox', cpu: 8, memoryGiB: 16, gpu: 0 },
] as const satisfies readonly ExampleWorkload[];

export const GPU_EXAMPLE = {
	label: 'One GPU',
	cpu: 4,
	memoryGiB: 16,
	gpu: 1,
} as const satisfies ExampleWorkload;

const WHOLE_MACHINE_LABEL = 'Whole machine';

export interface RateExample {
	label: string;
	shape: string;
	hostHourMicroUsd: bigint;
}

function computeShapeLabel(shape: ComputeShape, cpuClass: CpuClass): string {
	return [
		vcpuLabel(shape.cpu, cpuClass),
		`${shape.memoryGiB} GiB`,
		shape.gpu > 0 ? `${shape.gpu} GPU` : null,
	]
		.filter(Boolean)
		.join(' · ');
}

function rateExample(
	{ label, cpuClass = CpuClass.Dedicated, ...shape }: ExampleWorkload,
	rates: HostRates
): RateExample {
	return {
		label,
		shape: computeShapeLabel(shape, cpuClass),
		hostHourMicroUsd: computeHourMicroUsd(
			cpuClass === CpuClass.Shared ? sharedCpuRates(rates) : rates,
			shape
		),
	};
}

export function rateExamples(
	rates: HostRates,
	spec: MachineSpec
): RateExample[] {
	const workloads: readonly ExampleWorkload[] =
		spec.gpuCount > 0 ? [GPU_EXAMPLE] : EXAMPLE_WORKLOADS;
	return [
		...workloads
			.filter((workload) => shapeFits(workload, spec))
			.map((workload) => rateExample(workload, rates)),
		rateExample({ label: WHOLE_MACHINE_LABEL, ...machineShape(spec) }, rates),
	];
}
