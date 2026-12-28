/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DEFAULT_WORKLOAD_CPU,
	DEFAULT_WORKLOAD_DISK_GIB,
	DEFAULT_WORKLOAD_GPU,
	DEFAULT_WORKLOAD_MEMORY_GIB,
} from '@snapflow/schemas/workload/constants/workload.constants';

export const BUILD_WORKLOAD_DEFAULT_RESOURCES = {
	cpu: DEFAULT_WORKLOAD_CPU,
	memoryGiB: DEFAULT_WORKLOAD_MEMORY_GIB,
	diskGiB: DEFAULT_WORKLOAD_DISK_GIB,
	gpu: DEFAULT_WORKLOAD_GPU,
} as const;
