/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MachineUnavailableReason } from '../../marketplace/enums/machine-unavailable-reason.enum';
import { MachineUnavailableException } from '../exceptions/machine-unavailable.exception';
import { NoAvailableMachineError } from '../exceptions/no-available-machine.exception';

export function isCapacityError(error: unknown): boolean {
	return (
		error instanceof NoAvailableMachineError ||
		(error instanceof MachineUnavailableException &&
			error.reason === MachineUnavailableReason.FULL)
	);
}

export function isMachineOfflineError(error: unknown): boolean {
	return (
		error instanceof MachineUnavailableException &&
		error.reason === MachineUnavailableReason.OFFLINE
	);
}
