/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MachineUnavailableReason } from '../../marketplace/enums/machine-unavailable-reason.enum';
import { PlacementKind } from '../../marketplace/enums/placement-kind.enum';
import { MachineUnavailableException } from '../../placement/exceptions/machine-unavailable.exception';
import { isCapacityError } from '../../placement/utils/capacity-error.util';
import type { PlacementRequestDto } from '../../workload/dto/placement.dto';
import { ENVIRONMENT_ERRORS } from '../exceptions/environment-rule.exception';

const LASTING_REASONS: ReadonlySet<MachineUnavailableReason> = new Set([
	MachineUnavailableReason.TOO_SMALL,
	MachineUnavailableReason.ISOLATION_NOT_ALLOWED,
	MachineUnavailableReason.VOLUME_NOT_ACCEPTED,
	MachineUnavailableReason.MISSING_FEATURE,
]);

export function isLastingRefusal(
	error: unknown
): error is MachineUnavailableException {
	return (
		error instanceof MachineUnavailableException &&
		LASTING_REASONS.has(error.reason)
	);
}

export function placementFailure(
	error: unknown,
	{ request }: { request: Pick<PlacementRequestDto, 'kind'> }
): unknown {
	const machineUnavailable = error instanceof MachineUnavailableException;
	if (isCapacityError(error)) {
		return machineUnavailable || request.kind === PlacementKind.PINNED
			? ENVIRONMENT_ERRORS.machineFull()
			: error;
	}
	return machineUnavailable && !isLastingRefusal(error)
		? ENVIRONMENT_ERRORS.machineUnavailable()
		: error;
}
