/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type EscrowEvent, EscrowEventKind } from '@snapflow/api-client';
import type {
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import type {
	StatusRingShape,
	StatusRingTone,
} from '#lib/components/ui/status/status-ring.svelte';
import { formatDateTime } from '#lib/utils/format.ts';
import { formatHourlyPrice, formatUsd } from '#lib/utils/usd.ts';
import { unixSecondsDate } from './escrow-terms.ts';

type EscrowEventArgument = Extract<
	(typeof snapflowEscrowAbi | typeof snapflowDepositRouterAbi)[number],
	{ type: 'event' }
>['inputs'][number]['name'];

const EVENT_LABELS: Partial<Record<EscrowEventKind, string>> = {
	[EscrowEventKind.Deposited]: 'Deposit',
	[EscrowEventKind.RoutedDeposit]: 'Deposit',
	[EscrowEventKind.WithdrawalRequested]: 'Withdrawal requested',
	[EscrowEventKind.WithdrawalCancelled]: 'Withdrawal cancelled',
	[EscrowEventKind.Withdrawn]: 'Withdrawal completed',
	[EscrowEventKind.Claimed]: 'Charge',
	[EscrowEventKind.AccountSuspended]: 'Suspension started',
	[EscrowEventKind.SuspensionLifted]: 'Suspension lifted',
	[EscrowEventKind.DepositsDenied]: 'Deposits refused',
	[EscrowEventKind.DepositsAllowed]: 'Deposits allowed',
	[EscrowEventKind.AutoTopUpSet]: 'Auto top-up set',
	[EscrowEventKind.AutoTopUpExecuted]: 'Auto top-up',
	[EscrowEventKind.AutoTopUpDisabled]: 'Auto top-up turned off',
	[EscrowEventKind.AutoSweepSet]: 'Moving wallet USDC turned on',
	[EscrowEventKind.AutoSweepDisabled]: 'Moving wallet USDC turned off',
	[EscrowEventKind.Swept]: 'Moved from the team wallet',
	[EscrowEventKind.SignerAuthorized]: 'Automatic payments turned on',
	[EscrowEventKind.SignerThawed]: 'Automatic payments stopping',
	[EscrowEventKind.SignerRevoked]: 'Automatic payments key revoked',
	[EscrowEventKind.SignerLimitRaised]: 'Spending limits raised',
	[EscrowEventKind.SignerLimitLowerScheduled]: 'Hourly spending limit lowering',
	[EscrowEventKind.RelayFeePaid]: 'Network fee',
};

const AMOUNT_ARGUMENTS: Partial<Record<EscrowEventKind, EscrowEventArgument>> =
	{
		[EscrowEventKind.Deposited]: 'amount',
		[EscrowEventKind.WithdrawalRequested]: 'amount',
		[EscrowEventKind.WithdrawalCancelled]: 'amount',
		[EscrowEventKind.Withdrawn]: 'amount',
		[EscrowEventKind.Claimed]: 'amount',
		[EscrowEventKind.AutoTopUpSet]: 'amount',
		[EscrowEventKind.AutoTopUpExecuted]: 'amount',
		[EscrowEventKind.Swept]: 'amount',
		[EscrowEventKind.RelayFeePaid]: 'amount',
	};

export const CUSTOMER_MONEY_EVENT_KINDS = [
	EscrowEventKind.Deposited,
	EscrowEventKind.AutoTopUpExecuted,
	EscrowEventKind.Swept,
	EscrowEventKind.WithdrawalRequested,
	EscrowEventKind.WithdrawalCancelled,
	EscrowEventKind.Withdrawn,
	EscrowEventKind.Claimed,
	EscrowEventKind.RelayFeePaid,
	EscrowEventKind.AccountSuspended,
	EscrowEventKind.SuspensionLifted,
	EscrowEventKind.DepositsDenied,
	EscrowEventKind.DepositsAllowed,
] as const satisfies readonly EscrowEventKind[];

function argument(
	event: EscrowEvent,
	name: EscrowEventArgument
): string | undefined {
	return event.args[name];
}

export function escrowEventLabel(event: EscrowEvent): string {
	return EVENT_LABELS[event.kind] ?? event.kind;
}

export function escrowEventAmountMicroUsd(event: EscrowEvent): string | null {
	const name = AMOUNT_ARGUMENTS[event.kind];
	return name ? BigInt(argument(event, name) ?? 0).toString() : null;
}

const Direction = { In: 1, Out: -1, Neutral: 0 } as const;
type Direction = (typeof Direction)[keyof typeof Direction];

const DIRECTIONS: Partial<Record<EscrowEventKind, Direction>> = {
	[EscrowEventKind.Deposited]: Direction.In,
	[EscrowEventKind.AutoTopUpExecuted]: Direction.In,
	[EscrowEventKind.Swept]: Direction.In,
	[EscrowEventKind.Withdrawn]: Direction.Out,
	[EscrowEventKind.Claimed]: Direction.Out,
	[EscrowEventKind.RelayFeePaid]: Direction.Out,
};

export function escrowEventSignedMicroUsd(event: EscrowEvent): bigint | null {
	const amount = escrowEventAmountMicroUsd(event);
	if (amount === null) return null;
	const direction = DIRECTIONS[event.kind] ?? Direction.Neutral;
	return direction === Direction.Out ? -BigInt(amount) : BigInt(amount);
}

export function escrowEventSigned(event: EscrowEvent): boolean {
	return DIRECTIONS[event.kind] === Direction.In;
}

export function escrowEventReverted(event: EscrowEvent): boolean {
	return event.kind === EscrowEventKind.WithdrawalCancelled;
}

export interface EscrowEventStatus {
	shape: StatusRingShape;
	tone: StatusRingTone;
	label: string;
}

const NEUTRAL_DONE: EscrowEventStatus = {
	shape: 'check',
	tone: 'neutral',
	label: 'Confirmed',
};

const COMPLETED: EscrowEventStatus = {
	shape: 'check',
	tone: 'success',
	label: 'Completed',
};

const EVENT_STATUSES: Partial<Record<EscrowEventKind, EscrowEventStatus>> = {
	[EscrowEventKind.Deposited]: COMPLETED,
	[EscrowEventKind.AutoTopUpExecuted]: COMPLETED,
	[EscrowEventKind.WithdrawalRequested]: {
		shape: 'paused',
		tone: 'neutral',
		label: 'Requested',
	},
	[EscrowEventKind.WithdrawalCancelled]: {
		shape: 'cross',
		tone: 'neutral',
		label: 'Cancelled',
	},
	[EscrowEventKind.AccountSuspended]: {
		shape: 'alert',
		tone: 'error',
		label: 'Suspended',
	},
	[EscrowEventKind.DepositsDenied]: {
		shape: 'alert',
		tone: 'error',
		label: 'Refused',
	},
	[EscrowEventKind.SignerRevoked]: {
		shape: 'cross',
		tone: 'neutral',
		label: 'Revoked',
	},
	[EscrowEventKind.SignerThawed]: {
		shape: 'paused',
		tone: 'neutral',
		label: 'Stopped',
	},
	[EscrowEventKind.AutoTopUpDisabled]: {
		shape: 'cross',
		tone: 'neutral',
		label: 'Off',
	},
};

export function escrowEventStatus(event: EscrowEvent): EscrowEventStatus {
	return EVENT_STATUSES[event.kind] ?? NEUTRAL_DONE;
}

function dateArgument(
	event: EscrowEvent,
	name: EscrowEventArgument
): string | null {
	const seconds = argument(event, name);
	return seconds ? formatDateTime(unixSecondsDate(seconds)) : null;
}

function rateArgument(event: EscrowEvent): string | null {
	const hourlyCap = argument(event, 'hourlyCap');
	return hourlyCap ? formatHourlyPrice(hourlyCap) : null;
}

function limitsArgument(event: EscrowEvent): string | null {
	const rate = rateArgument(event);
	const spendCap = argument(event, 'spendCap');
	return rate && spendCap ? `${rate}, ${formatUsd(spendCap)} in total` : rate;
}

export function escrowEventDetail(event: EscrowEvent): string | null {
	switch (event.kind) {
		case EscrowEventKind.SignerAuthorized:
		case EscrowEventKind.SignerLimitRaised:
			return limitsArgument(event);
		case EscrowEventKind.SignerLimitLowerScheduled: {
			const rate = rateArgument(event);
			const effectiveAt = dateArgument(event, 'effectiveAt');
			return rate && effectiveAt ? `${rate} from ${effectiveAt}` : rate;
		}
		case EscrowEventKind.AccountSuspended: {
			const endsAt = dateArgument(event, 'endsAt');
			return endsAt ? `until ${endsAt}` : null;
		}
		default:
			return null;
	}
}
