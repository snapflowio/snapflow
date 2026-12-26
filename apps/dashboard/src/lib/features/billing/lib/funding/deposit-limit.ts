/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type EscrowAccount, EscrowDepositLimit } from '@snapflow/api-client';
import { formatUsd } from '#lib/utils/usd.ts';

const NEAR_LIMIT_PARTS = 10n;
const WAITING_NOTE = "Extra USDC stays in your team wallet until there's room.";
const RESUMES_NOTE =
	'Moving wallet USDC and auto top-ups resume on their own as your balance is spent.';
const CLOSED_TITLE = 'Deposits are paused right now.';
const CLOSED_NOTE = 'Extra USDC stays in your team wallet until they reopen.';
const DENIED_TITLE = 'Deposits are refused for this account.';
const SUSPENDED_TITLE = 'Deposits are paused while payments are suspended.';

export interface DepositLimitNotice {
	title: string;
	description: string;
}

export interface DepositLimit {
	room: bigint;
	reached: boolean;
	notice: DepositLimitNotice | null;
	automationNote: string | null;
	aboveRoomMessage: string;
}

function capName(account: EscrowAccount): string {
	return account.depositLimit === EscrowDepositLimit.TotalCap
		? "the beta's total deposit limit"
		: `the beta deposit limit of ${formatUsd(account.depositCaps.perTeamMicroUsd)} per team`;
}

function reachedTitle(account: EscrowAccount): string {
	return account.depositLimit === EscrowDepositLimit.TotalCap
		? "The beta's total deposit limit is reached."
		: `You've reached the beta deposit limit of ${formatUsd(account.depositCaps.perTeamMicroUsd)} per team.`;
}

function refusedLimit(title: string, notice: DepositLimitNotice | null) {
	return {
		room: 0n,
		reached: true,
		notice,
		automationNote: null,
		aboveRoomMessage: title,
	} satisfies DepositLimit;
}

export function depositLimit(account: EscrowAccount): DepositLimit {
	if (account.depositsDenied) return refusedLimit(DENIED_TITLE, null);
	if (account.suspension) return refusedLimit(SUSPENDED_TITLE, null);
	if (account.depositLimit === EscrowDepositLimit.Closed) {
		return refusedLimit(CLOSED_TITLE, {
			title: CLOSED_TITLE,
			description: CLOSED_NOTE,
		});
	}
	const room = BigInt(account.depositRoomMicroUsd);
	const left = formatUsd(room.toString());
	if (room === 0n) {
		return {
			room,
			reached: true,
			notice: {
				title: reachedTitle(account),
				description: `${WAITING_NOTE} ${RESUMES_NOTE}`,
			},
			automationNote: `Waiting for room under ${capName(account)}. ${RESUMES_NOTE}`,
			aboveRoomMessage: reachedTitle(account),
		};
	}
	const near =
		room * NEAR_LIMIT_PARTS < BigInt(account.depositCaps.perTeamMicroUsd);
	return {
		room,
		reached: false,
		notice: near
			? {
					title: `${left} left under ${capName(account)}.`,
					description: `Deposits above that wait in your team wallet. ${RESUMES_NOTE}`,
				}
			: null,
		automationNote: near
			? `Deposits at most ${left} for now because of ${capName(account)}. ${RESUMES_NOTE}`
			: null,
		aboveRoomMessage: `Only ${left} more fits under ${capName(account)}.`,
	};
}
