/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type HostMachineEarnings,
	MachinePayoutState,
} from '@snapflow/api-client';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { EarningsStatus } from './earnings-status.ts';

export type PayoutChange = Pick<
	HostMachineEarnings,
	'hostAddress' | 'payoutAddress' | 'pendingPayoutAddress' | 'payoutEffectiveAt'
>;

export const PAYOUT_STATE_STATUS = {
	[MachinePayoutState.Unregistered]: {
		label: 'Waiting for the machine',
		shape: 'empty',
		tone: 'neutral',
		description:
			'The machine registers the payout wallet on-chain on its next check.',
	},
	[MachinePayoutState.Registering]: {
		label: 'Registering',
		shape: 'half',
		tone: 'neutral',
		live: true,
		description: 'The payout wallet registration is on its way on-chain.',
	},
	[MachinePayoutState.Pinned]: {
		label: 'Registered',
		shape: 'check',
		tone: 'success',
		description: 'The escrow pays this machine only to the payout wallet.',
	},
	[MachinePayoutState.ChangePending]: {
		label: 'Change pending',
		shape: 'half',
		tone: 'warning',
		live: true,
		description:
			'The new payout wallet takes effect once the waiting period ends.',
	},
	[MachinePayoutState.UnapprovedChange]: {
		label: 'Unexpected change',
		shape: 'alert',
		tone: 'error',
		description:
			'A change to an address that is not your payout wallet is scheduled. Cancel it from the current payout wallet.',
	},
} as const satisfies Record<MachinePayoutState, EarningsStatus>;

export const PAYOUT_REGISTERED_STATES: ReadonlySet<MachinePayoutState> =
	new Set([
		MachinePayoutState.Pinned,
		MachinePayoutState.ChangePending,
		MachinePayoutState.UnapprovedChange,
	]);

export function payoutChangePending(
	change: PayoutChange,
	now: number
): boolean {
	return (
		change.pendingPayoutAddress !== null &&
		change.payoutEffectiveAt !== null &&
		Date.parse(change.payoutEffectiveAt) > now
	);
}

export function payoutChangeRemainingSeconds(
	effectiveAt: string,
	now: number
): number {
	return (Date.parse(effectiveAt) - now) / MILLISECONDS_PER_SECOND;
}
