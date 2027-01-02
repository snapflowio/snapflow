/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ConflictException } from '@nestjs/common';
import { MachineUnavailableReason } from '../../marketplace/enums/machine-unavailable-reason.enum';
import type { PlacementAlternativeDto } from '../../workload/dto/quote.dto';
import { WorkloadPlacementErrorCode } from '../../workload/enums/workload-placement-error-code.enum';

const NEXT_STEP =
	'Pick another machine, or let Snapflow choose any machine that matches.';

const REASON_NEXT_STEP: Readonly<
	Partial<Record<MachineUnavailableReason, string>>
> = {
	[MachineUnavailableReason.ISOLATION_NOT_ALLOWED]:
		'Allow container isolation, choose the machine again to accept it, or pick a machine that runs virtual machines.',
	[MachineUnavailableReason.VOLUME_NOT_ACCEPTED]:
		'Pick a machine that runs virtual machines.',
};

const REASON_MESSAGE: Readonly<Record<MachineUnavailableReason, string>> = {
	[MachineUnavailableReason.FULL]:
		'The chosen machine has no room for this now.',
	[MachineUnavailableReason.TOO_SMALL]:
		'This needs more CPU, memory, disk or GPUs than the chosen machine has.',
	[MachineUnavailableReason.OFFLINE]: 'The chosen machine is offline now.',
	[MachineUnavailableReason.PAUSED]:
		'The chosen machine is paused and takes nothing new now.',
	[MachineUnavailableReason.NOT_QUALIFIED]:
		'The chosen machine has not passed its checks yet, or failed them. Its page in the dashboard shows why.',
	[MachineUnavailableReason.NOT_OFFERED]:
		'The chosen machine is not offered for rent.',
	[MachineUnavailableReason.EXPOSURE_LIMITED]:
		'The host of the chosen machine has reached its limit for rentals now.',
	[MachineUnavailableReason.OUTSIDE_PLACEMENT_POLICY]:
		"The chosen machine is outside the project's placement policy: it is not in an allowed country, or it is not Verified.",
	[MachineUnavailableReason.ISOLATION_NOT_ALLOWED]:
		'The chosen machine runs containers with gVisor instead of virtual machines, and container isolation is not allowed for this.',
	[MachineUnavailableReason.VOLUME_ELSEWHERE]:
		'A volume of this sandbox is stored on another machine, so it can only run there.',
	[MachineUnavailableReason.VOLUME_NOT_ACCEPTED]:
		'The chosen machine runs containers with gVisor and only takes volumes it wrote itself.',
	[MachineUnavailableReason.MISSING_FEATURE]:
		'This needs a feature that the chosen machine does not have, such as Docker inside the sandbox.',
	[MachineUnavailableReason.GPU_ONLY]:
		'The chosen machine rents out its GPU, so it takes other work only from customers who already run something on it.',
	[MachineUnavailableReason.INTERRUPTIBLE_ONLY]:
		'The GPU of the chosen machine draws the screen of its host, so it takes only interruptible work.',
	[MachineUnavailableReason.GPU_STOPPED]:
		'The host of the chosen machine is not renting out its GPU now.',
};

export class MachineUnavailableException extends ConflictException {
	constructor(
		machineId: string,
		readonly reason: MachineUnavailableReason,
		alternatives: readonly PlacementAlternativeDto[]
	) {
		super({
			code: WorkloadPlacementErrorCode.MACHINE_UNAVAILABLE,
			message: `${REASON_MESSAGE[reason]} ${REASON_NEXT_STEP[reason] ?? NEXT_STEP}`,
			machineId,
			reason,
			alternatives,
		});
	}
}
