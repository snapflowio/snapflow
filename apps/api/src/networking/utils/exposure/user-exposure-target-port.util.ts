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
import {
	RESERVED_RUNTIME_TARGET_PORTS,
	RESERVED_SERVICE_TARGET_PORTS,
} from '../../constants/exposure.constants';
import { NETWORKING_LIMITS } from '../../constants/networking.constants';
import { NetworkingErrorCode } from '../../enums/networking-error-code.enum';

const reservedRuntimeTargetPorts = new Set<number>(
	RESERVED_RUNTIME_TARGET_PORTS
);
const reservedServiceTargetPorts = new Set<number>(
	RESERVED_SERVICE_TARGET_PORTS
);

export function isReservedServiceTargetPort(targetPort: number): boolean {
	return reservedServiceTargetPorts.has(targetPort);
}

export function assertServiceTargetPort(targetPort: number): void {
	if (isReservedServiceTargetPort(targetPort)) throw portReserved(targetPort);
}

export function exposurePortInvalid(): BadRequestException {
	return new BadRequestException(
		apiError(
			NetworkingErrorCode.EXPOSURE_PORT_INVALID,
			'The target port is invalid. Use a port from 1 to 65535.'
		)
	);
}

export function assertUserExposureTargetPort(targetPort: number): void {
	if (
		!Number.isInteger(targetPort) ||
		targetPort < NETWORKING_LIMITS.minimumPort ||
		targetPort > NETWORKING_LIMITS.maximumPort
	) {
		throw exposurePortInvalid();
	}
	if (reservedRuntimeTargetPorts.has(targetPort)) {
		throw portReserved(targetPort);
	}
}

function portReserved(targetPort: number): BadRequestException {
	return new BadRequestException(
		apiError(
			NetworkingErrorCode.EXPOSURE_PORT_INVALID,
			`Port ${targetPort} is reserved for a Snapflow system service. Choose another port.`
		)
	);
}
