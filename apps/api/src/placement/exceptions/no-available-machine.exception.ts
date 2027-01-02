/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException } from '@nestjs/common';
import { locationConstraintCode } from '../../location/utils/location-constraint.util';
import type { GetMachineParams } from '../../machine/types/machine-scheduling.types';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import { WorkloadErrorCode } from '../../workload/enums/workload-error-code.enum';

const NO_AVAILABLE_MACHINES_MESSAGE = 'No machine has room for this now';
const CONTAINER_ISOLATION_STEP = 'allow container isolation';
const LIST_SEPARATOR = ', ';

type UnmetRequest = Partial<
	Pick<GetMachineParams, 'gpu' | 'gpuType' | 'placement' | 'placementPolicy'>
>;

function containerIsolationHelps({ gpu, placement }: UnmetRequest): boolean {
	return (
		gpu === 0 &&
		placement?.kind === PlacementKind.FLEXIBLE &&
		!placement.trustedMachinesOnly &&
		!placement.allowContainerIsolation
	);
}

function nextStepMessage(request: UnmetRequest): string {
	const steps = [
		'Pick another listing',
		'widen the location, price or GPU filters',
		...(containerIsolationHelps(request) ? [CONTAINER_ISOLATION_STEP] : []),
		'or try again in a few minutes',
	];
	return `${steps.join(LIST_SEPARATOR)}.`;
}

function unmetRequestMessage(request: UnmetRequest): string {
	const { gpuType, placement, placementPolicy } = request;

	const parts = [NO_AVAILABLE_MACHINES_MESSAGE];
	if (placementPolicy?.allowedCountries.length) {
		parts.push(
			`in the project's allowed countries (${placementPolicy.allowedCountries.join(LIST_SEPARATOR)})`
		);
	}
	if (placementPolicy?.verifiedOnly) {
		parts.push('among Verified machines');
	}
	if (placement?.kind === PlacementKind.FLEXIBLE) {
		if (placement.locations.length > 0) {
			parts.push(
				`in ${placement.locations.map(locationConstraintCode).join(LIST_SEPARATOR)}`
			);
		}
	}
	if (Array.isArray(gpuType) && gpuType.length > 0) {
		parts.push(`with GPU type: ${gpuType.join(LIST_SEPARATOR)}`);
	}
	if (placement?.minimumGpuMemoryGiB !== undefined) {
		parts.push(
			`with at least ${placement.minimumGpuMemoryGiB} GiB memory per GPU`
		);
	}
	return `${parts.join(' ')}. ${nextStepMessage(request)}`;
}

export class NoAvailableMachineError extends BadRequestException {
	constructor(request: UnmetRequest = {}) {
		super({
			code: WorkloadErrorCode.NO_AVAILABLE_MACHINE,
			message: unmetRequestMessage(request),
		});
	}
}
