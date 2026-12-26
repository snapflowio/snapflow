/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	RequestTimeoutException,
	ServiceUnavailableException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	BUILD_TIMEOUT_MINUTES,
	BUILDER_RESOURCES,
} from '../constants/build.constants';
import { BuildErrorCode } from '../enums/build-error-code.enum';

const NO_RESULT_REASON = 'the machine did not report a result';

export class BuildSourceUnavailableException extends BadRequestException {
	constructor(reason: string | null) {
		super(
			apiError(
				BuildErrorCode.FAILED,
				`The build failed: ${reason || NO_RESULT_REASON}`
			)
		);
	}
}

export class BuildReservationEndedException extends ServiceUnavailableException {
	constructor() {
		super(
			apiError(
				BuildErrorCode.RESERVATION_ENDED,
				'The build was stopped because its machine is no longer available. Bring the machine back online or choose another one for the environment, then deploy again.'
			)
		);
	}
}

export const BUILD_ERRORS = {
	failed: (reason: string | null) =>
		new BadRequestException(
			apiError(
				BuildErrorCode.FAILED,
				`The build failed: ${reason || NO_RESULT_REASON}`
			)
		),
	timedOut: () =>
		new RequestTimeoutException(
			apiError(
				BuildErrorCode.TIMED_OUT,
				`The build did not finish within ${BUILD_TIMEOUT_MINUTES} minutes and was stopped.`
			)
		),
	noCapacity: () =>
		new ServiceUnavailableException(
			apiError(
				BuildErrorCode.NO_CAPACITY,
				`The machine has no room to build this app. A build needs ${BUILDER_RESOURCES.cpu} vCPUs, ${BUILDER_RESOURCES.memory} GiB of memory and ${BUILDER_RESOURCES.disk} GiB of disk until it finishes. Stop another service on the machine or choose a larger machine, then deploy again.`
			)
		),
	noMachineForImage: () =>
		new ConflictException(
			apiError(
				BuildErrorCode.NO_CAPACITY,
				`No machine that matches this request can build the image. A build needs ${BUILDER_RESOURCES.cpu} vCPUs, ${BUILDER_RESOURCES.memory} GiB of memory and ${BUILDER_RESOURCES.disk} GiB of disk until it finishes. Choose a larger machine, or start from a snapshot or an image that is already built.`
			)
		),
	sourceUnavailable: (reason: string | null) =>
		new BuildSourceUnavailableException(reason),
	reservationEnded: () => new BuildReservationEndedException(),
} as const;
