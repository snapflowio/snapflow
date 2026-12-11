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
import type { TemplateGpu } from '@snapflow/schemas/template/schemas/template-resources.schema';
import type { Machine } from '../../machine/entities/machine.entity';
import {
	TEMPLATE_GPU_COUNT,
	TEMPLATE_PREWARM,
	TEMPLATE_PREWARM_TOP_N,
} from '../constants/template.constants';
import type { TemplatePrewarmCandidate } from '../queries/template-prewarm.query';

const PERCENT = 100;

type PrewarmMachine = Pick<
	Machine,
	'gpuCount' | 'gpuMemoryGib' | 'diskGiB' | 'currentDiskUsagePercentage'
>;

export function machineFitsTemplateGpu(
	machine: Pick<Machine, 'gpuCount' | 'gpuMemoryGib'>,
	gpu: TemplateGpu
): boolean {
	if (gpu === TEMPLATE_NO_GPU || gpu.mode === TEMPLATE_GPU_MODE.OPTIONAL) {
		return true;
	}
	return (
		machine.gpuCount >= TEMPLATE_GPU_COUNT &&
		machine.gpuMemoryGib >= gpu.minimumMemoryGiB
	);
}

function estimatedSizeGiB(candidate: TemplatePrewarmCandidate): number {
	return Math.ceil(candidate.size ?? candidate.disk);
}

export function selectTemplatePrewarmCandidates(
	machine: PrewarmMachine,
	candidates: readonly TemplatePrewarmCandidate[],
	targetedRefs: ReadonlySet<string>
): TemplatePrewarmCandidate[] {
	const reservedGiB =
		machine.diskGiB * TEMPLATE_PREWARM.minimumFreeDiskFraction;
	let freeGiB =
		(machine.diskGiB * (PERCENT - machine.currentDiskUsagePercentage)) /
		PERCENT;
	const selected: TemplatePrewarmCandidate[] = [];
	for (const candidate of candidates.slice(0, TEMPLATE_PREWARM_TOP_N)) {
		if (!machineFitsTemplateGpu(machine, candidate.gpu)) continue;
		if (!targetedRefs.has(candidate.ref)) {
			const sizeGiB = estimatedSizeGiB(candidate);
			if (freeGiB - sizeGiB < reservedGiB) continue;
			freeGiB -= sizeGiB;
		}
		selected.push(candidate);
	}
	return selected;
}
