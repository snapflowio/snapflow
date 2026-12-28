/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */
import type { AdminSettlementMargin } from '@snapflow/api-client';

export interface MarginReserve {
	id: string;
	label: string;
	info: string;
	microUsd: string;
}

export function marginReserves(margin: AdminSettlementMargin): MarginReserve[] {
	return [
		{
			id: 'owed',
			label: 'Owed to hosts',
			info: 'Collected from customers and not posted to hosts yet. Hosts under a sanctions block are counted under blocked instead.',
			microUsd: margin.owedToHostsMicroUsd,
		},
		{
			id: 'blocked',
			label: 'Blocked, still in the contract',
			info: 'Earnings of sanctioned hosts that wait for their transfer to the Blocked Property Safe.',
			microUsd: margin.blockedMicroUsd,
		},
		{
			id: 'vat',
			label: 'VAT owed',
			info: 'VAT collected from or billed to customers and not recorded as paid to the tax authority yet, including usage whose bill is not final.',
			microUsd: margin.consumptionTaxMicroUsd,
		},
		{
			id: 'refunds',
			label: 'Refunds pending',
			info: 'Refunds that are granted and wait for the treasury Safe to pay them.',
			microUsd: margin.refundsPendingMicroUsd,
		},
		{
			id: 'prepaid',
			label: 'Prepaid by teams',
			info: 'Credits granted and claims collected that the teams have not used on charges yet.',
			microUsd: margin.prepaidMicroUsd,
		},
	];
}

export function hostReductionsPending(margin: AdminSettlementMargin): boolean {
	return BigInt(margin.hostReductionsPendingMicroUsd) > 0n;
}

export function marginWithdrawable(margin: AdminSettlementMargin): boolean {
	return BigInt(margin.withdrawableMicroUsd) > 0n;
}

export function marginShort(margin: AdminSettlementMargin): boolean {
	return BigInt(margin.shortfallMicroUsd) > 0n;
}

export const BlockedSafeState = {
	NotConfigured: 'not_configured',
	Matches: 'matches',
	Differs: 'differs',
} as const;

export type BlockedSafeState =
	(typeof BlockedSafeState)[keyof typeof BlockedSafeState];

export function blockedSafeState(
	margin: AdminSettlementMargin
): BlockedSafeState {
	if (margin.blockedSafeBalanceMicroUsd === null) {
		return BlockedSafeState.NotConfigured;
	}
	return BigInt(margin.blockedSafeBalanceMicroUsd) ===
		BigInt(margin.blockedInSafeMicroUsd)
		? BlockedSafeState.Matches
		: BlockedSafeState.Differs;
}
