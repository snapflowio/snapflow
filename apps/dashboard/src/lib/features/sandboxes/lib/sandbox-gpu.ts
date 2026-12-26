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
const ANY_GPU_LABEL = 'Any';

export function sandboxGpuLabel({
	gpu,
	gpuType,
}: Pick<Sandbox, 'gpu' | 'gpuType'>): string {
	return gpu > 0
		? `${gpu} × ${gpuType ? gpuCardName(gpuType) : ANY_GPU_LABEL}`
		: NO_GPU_LABEL;
}
