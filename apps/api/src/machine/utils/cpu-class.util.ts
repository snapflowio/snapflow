/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SHARED_VCPUS_PER_GUARANTEED_VCPU } from '@snapflow/schemas/marketplace/constants/pricing.constants';
import type { CpuShare } from '../dto/contract/workload-spec.dto';
import { CpuClass } from '../enums/cpu-class.enum';

const MILLI_VCPUS_PER_VCPU = 1_000;

interface CpuClassRequest {
	cpuClass: CpuClass;
	gpu: number;
	wholeMachine: boolean;
}

export function admittedCpuClass({
	cpuClass,
	gpu,
	wholeMachine,
}: CpuClassRequest): CpuClass {
	return gpu > 0 || wholeMachine ? CpuClass.DEDICATED : cpuClass;
}

export function cpuShareOf({
	organizationId,
	cpu,
	cpuClass,
}: {
	organizationId: string;
	cpu: number;
	cpuClass: CpuClass;
}): CpuShare | undefined {
	if (cpuClass === CpuClass.DEDICATED) return undefined;
	return {
		group: organizationId,
		guaranteedMilliVcpus:
			(cpu * MILLI_VCPUS_PER_VCPU) / SHARED_VCPUS_PER_GUARANTEED_VCPU,
	};
}
