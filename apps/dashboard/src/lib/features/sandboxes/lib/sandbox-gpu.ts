/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Sandbox } from '@snapflow/api-client';
import { gpuCardName } from '@snapflow/schemas/gpu/utils/gpu-catalog.util';

const NO_GPU_LABEL = 'None';
const ANY_GPU_LABEL = 'any GPU';
const SINGLE_ANY_GPU_LABEL = 'Any GPU';

export function sandboxGpuLabel({
	gpu,
	gpuType,
}: Pick<Sandbox, 'gpu' | 'gpuType'>): string {
	if (gpu === 0) return NO_GPU_LABEL;
	if (gpu === 1 && !gpuType) return SINGLE_ANY_GPU_LABEL;
	return `${gpu} × ${gpuType ? gpuCardName(gpuType) : ANY_GPU_LABEL}`;
}
