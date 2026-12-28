/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { ControlWakeService } from '../../infra/control-wake/services/control-wake.service';
import { SETTLEMENT_WAKE_TOPIC } from '../../settlement/constants/payment-channel.constants';
import type { Machine } from '../entities/machine.entity';
import { MachineState } from '../enums/machine-state.enum';

export function isMachineDraining(
	machine: Pick<Machine, 'draining' | 'state'>
): boolean {
	return machine.draining || machine.state === MachineState.DRAINING;
}

export function wakeSettlementOnDrainingChange(
	wakes: ControlWakeService,
	manager: EntityManager,
	machine: Pick<Machine, 'id' | 'draining' | 'state'>,
	wasDraining: boolean
): void {
	if (isMachineDraining(machine) === wasDraining) return;
	wakes.notifyAfterCommit(manager, SETTLEMENT_WAKE_TOPIC, [machine.id]);
}
