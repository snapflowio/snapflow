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
import { MINIMUM_DOCKER_DISK_GIB } from '../../constants/workload-pod.constants';
import type { Workload } from '../../entities/workload.entity';
import { GuestCapability } from '../../enums/guest-capability.enum';
import { WorkloadErrorCode } from '../../enums/workload-error-code.enum';

const CAPABILITY_ORDER = [
	GuestCapability.DESKTOP,
	GuestCapability.DOCKER,
] as const;

export function normalizeWorkloadCapabilities(
	capabilities: readonly GuestCapability[] | undefined
): GuestCapability[] {
	const normalized = new Set(capabilities ?? []);
	return CAPABILITY_ORDER.filter((capability) => normalized.has(capability));
}

export function assertGpuCapabilities({
	capabilities,
	gpu,
}: Pick<Workload, 'capabilities' | 'gpu'>): void {
	if (gpu > 0 && capabilities.includes(GuestCapability.DOCKER)) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.GPU_WITH_DOCKER,
				'A sandbox with a GPU cannot run Docker. Leave Docker out, or run the container as the sandbox itself.'
			)
		);
	}
}

export function assertCapabilityDisk({
	capabilities,
	disk,
}: Pick<Workload, 'capabilities' | 'disk'>): void {
	if (
		capabilities.includes(GuestCapability.DOCKER) &&
		disk < MINIMUM_DOCKER_DISK_GIB
	) {
		throw new BadRequestException(
			apiError(
				WorkloadErrorCode.DISK_TOO_SMALL,
				`Docker needs a disk of at least ${MINIMUM_DOCKER_DISK_GIB} GiB, but the disk has ${disk} GiB. Choose a larger disk.`
			)
		);
	}
}
