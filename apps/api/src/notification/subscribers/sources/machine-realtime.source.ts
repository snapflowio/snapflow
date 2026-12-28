/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { toMachineDto } from '../../../machine/dto/machine.dto';
import { Machine } from '../../../machine/entities/machine.entity';
import { MachineState } from '../../../machine/enums/machine-state.enum';
import {
	enumGuard,
	outboxSource,
} from '../../utils/realtime-outbox-source.util';

const isMachineState = enumGuard(MachineState);

export const machineRealtimeSource = outboxSource(Machine, {
	created: (machine) => ({
		topic: REALTIME_TOPIC.MACHINE_CREATED,
		machine: toMachineDto(machine),
	}),
	updated: {
		state: (machine, previous) =>
			isMachineState(previous)
				? {
						topic: REALTIME_TOPIC.MACHINE_STATE_UPDATED,
						machine: toMachineDto(machine),
						oldState: previous,
						newState: machine.state,
					}
				: null,
		unschedulable: (machine, previous) =>
			typeof previous === 'boolean'
				? {
						topic: REALTIME_TOPIC.MACHINE_UNSCHEDULABLE_UPDATED,
						machine: toMachineDto(machine),
						oldUnschedulable: previous,
						newUnschedulable: machine.unschedulable,
					}
				: null,
	},
});
