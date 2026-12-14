/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MACHINE_UPDATE_ROLLOUT } from '../../constants/machine-update.constants';
import type { MachineUpdatePhase } from '../../enums/machine-update-phase.enum';

const SLOT_RELEASING_PHASES: ReadonlySet<MachineUpdatePhase> = new Set(
	MACHINE_UPDATE_ROLLOUT.SLOT_RELEASING_PHASES
);

export function releasesUpdateSlot(phase: MachineUpdatePhase): boolean {
	return SLOT_RELEASING_PHASES.has(phase);
}
