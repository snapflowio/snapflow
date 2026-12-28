/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type EscrowEvent, EscrowEventKind } from '@snapflow/api-client';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { sameAddress } from '#lib/features/wallet/lib/payment-wallet.ts';

export const PAYOUT_PIN_EVENTS_LIMIT = 100;

export const PAYOUT_PIN_EVENT_KINDS = [
	EscrowEventKind.PayoutAddressSet,
	EscrowEventKind.PayoutChangeScheduled,
	EscrowEventKind.PayoutChangeCancelled,
] as const satisfies readonly EscrowEventKind[];

const PayoutChangeArgument = {
	Host: 'host',
	Current: 'current',
	Pending: 'pending',
	EffectiveAt: 'effectiveAt',
} as const;

export interface PayoutChange {
	hostAddress: string;
	currentAddress: string;
	pendingAddress: string;
	effectiveAt: string;
	unapproved: boolean;
}

function newestFirst(left: EscrowEvent, right: EscrowEvent): number {
	return right.blockNumber - left.blockNumber || right.logIndex - left.logIndex;
}

function scheduledChange(
	event: EscrowEvent,
	payoutWallet: string | undefined,
	now: number
): PayoutChange | null {
	const host = event.args[PayoutChangeArgument.Host];
	const current = event.args[PayoutChangeArgument.Current];
	const pending = event.args[PayoutChangeArgument.Pending];
	const effectiveSeconds = event.args[PayoutChangeArgument.EffectiveAt];
	if (!(host && current && pending && effectiveSeconds)) return null;
	const effectiveAt = Number(effectiveSeconds) * MILLISECONDS_PER_SECOND;
	if (effectiveAt <= now) return null;
	return {
		hostAddress: host,
		currentAddress: current,
		pendingAddress: pending,
		effectiveAt: new Date(effectiveAt).toISOString(),
		unapproved: !sameAddress(pending, payoutWallet),
	};
}

export function pendingPayoutChanges(
	events: readonly EscrowEvent[],
	payoutWallet: string | undefined,
	now: number
): PayoutChange[] {
	const latest = new Map<string, EscrowEvent>();
	for (const event of events.toSorted(newestFirst)) {
		const host = event.args[PayoutChangeArgument.Host]?.toLowerCase();
		if (host && !latest.has(host)) latest.set(host, event);
	}
	return [...latest.values()].flatMap((event) => {
		if (event.kind !== EscrowEventKind.PayoutChangeScheduled) return [];
		const change = scheduledChange(event, payoutWallet, now);
		return change ? [change] : [];
	});
}
