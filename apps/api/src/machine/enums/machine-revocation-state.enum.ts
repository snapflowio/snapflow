/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export const MachineRevocationState = {
	EVACUATING: 'evacuating',
	EVACUATED: 'evacuated',
	ERASE_ORDERED: 'erase_ordered',
	ERASED: 'erased',
	CANCELLED: 'cancelled',
} as const;

export type MachineRevocationState =
	(typeof MachineRevocationState)[keyof typeof MachineRevocationState];

export const EVACUATION_STATES = [
	MachineRevocationState.EVACUATING,
	MachineRevocationState.EVACUATED,
] as const satisfies readonly MachineRevocationState[];

export const OPEN_REVOCATION_STATES = [
	...EVACUATION_STATES,
	MachineRevocationState.ERASE_ORDERED,
] as const satisfies readonly MachineRevocationState[];

export const FINAL_REVOCATION_STATES = [
	MachineRevocationState.ERASE_ORDERED,
	MachineRevocationState.ERASED,
] as const satisfies readonly MachineRevocationState[];

export const machineRevocationStateSchema = contract(
	'MachineRevocationState',
	z.enum(MachineRevocationState)
);
