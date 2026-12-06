/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { MachineUpdatePhase } from '../enums/machine-update-phase.enum';

export const MACHINE_UPDATE_ROLLOUT = {
	CONCURRENT_SHARE: 0.1,
	MINIMUM_CONCURRENT: 1,
	SLOT_LEASE_MS: MILLISECONDS_PER_HOUR,
	LOCK_KEY: 'machine-update-rollout',
	SLOT_RELEASING_PHASES: [
		MachineUpdatePhase.IDLE,
		MachineUpdatePhase.READY,
		MachineUpdatePhase.FAILED,
	],
} as const;

export const MACHINE_UPDATE_TEXT_MAX_LENGTH = 2_048;
