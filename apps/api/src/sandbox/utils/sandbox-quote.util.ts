/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BUILD_WORKLOAD_DEFAULT_RESOURCES } from '../../workload/constants/workload-build.constants';
import type { WorkloadQuoteInput } from '../../workload/services/admission/workload-quote.service';
import type { CreateSandboxDto } from '../dto/create-sandbox.dto';

export function sandboxCreateQuote(dto: CreateSandboxDto): WorkloadQuoteInput {
	const quoted = {
		placement: dto.placement,
		cpuClass: dto.cpuClass,
		gpu: dto.gpu,
		gpuType: dto.gpuType,
		capabilities: dto.capabilities,
	};
	if (!dto.buildInfo) {
		return {
			...quoted,
			snapshot: dto.snapshot,
			cpu: dto.cpu,
			memory: dto.memory,
			disk: dto.disk,
		};
	}
	return {
		...quoted,
		cpu: dto.cpu ?? BUILD_WORKLOAD_DEFAULT_RESOURCES.cpu,
		memory: dto.memory ?? BUILD_WORKLOAD_DEFAULT_RESOURCES.memoryGiB,
		disk: dto.disk ?? BUILD_WORKLOAD_DEFAULT_RESOURCES.diskGiB,
	};
}
