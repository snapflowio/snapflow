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

export const MachinePayoutState = {
	UNREGISTERED: 'unregistered',
	REGISTERING: 'registering',
	PINNED: 'pinned',
	CHANGE_PENDING: 'change_pending',
	UNAPPROVED_CHANGE: 'unapproved_change',
} as const;

export const PINNED_PAYOUT_STATES: ReadonlySet<MachinePayoutState> = new Set([
	MachinePayoutState.PINNED,
	MachinePayoutState.CHANGE_PENDING,
]);

export type MachinePayoutState =
	(typeof MachinePayoutState)[keyof typeof MachinePayoutState];

export const machinePayoutStateSchema = contract(
	'MachinePayoutState',
	z.enum(MachinePayoutState)
);
