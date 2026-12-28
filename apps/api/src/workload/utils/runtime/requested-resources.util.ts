/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { admittedCpuClass } from '../../../machine/utils/cpu-class.util';
import type { ResizeWorkloadDto } from '../../dto/resize-workload.dto';
import type { Workload } from '../../entities/workload.entity';
import { WorkloadErrorCode } from '../../enums/workload-error-code.enum';

export type RequestedResources = Pick<
	Workload,
	'cpu' | 'cpuClass' | 'mem' | 'disk'
>;

export function requestedResources(
	workload: RequestedResources &
		Pick<Workload, 'gpu' | 'placementWholeMachine'>,
	request: ResizeWorkloadDto
): RequestedResources {
	if (request.disk !== undefined && request.disk < workload.disk) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.RESIZE_INVALID,
				'The disk cannot shrink. Request a disk at least as large as the current one.'
			)
		);
	}
	return {
		cpu: request.cpu ?? workload.cpu,
		cpuClass: admittedCpuClass({
			cpuClass: request.cpuClass ?? workload.cpuClass,
			gpu: workload.gpu,
			wholeMachine: workload.placementWholeMachine,
		}),
		mem: request.memory ?? workload.mem,
		disk: request.disk ?? workload.disk,
	};
}

export function changesResources(
	workload: RequestedResources,
	resources: RequestedResources
): boolean {
	return (
		resources.cpu !== workload.cpu ||
		resources.cpuClass !== workload.cpuClass ||
		resources.mem !== workload.mem ||
		resources.disk !== workload.disk
	);
}
