/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BILLING_LEDGER_PURGED_OWNER,
	BillingLedgerDescriptionCode,
	BillingLedgerOwnerKind,
	BillingLedgerSide,
	BillingLedgerSourceType,
} from '../../constants/billing.constants';
import type { RemovedLedgerBalance } from '../../queries/ledger-retention.query';
import type {
	BillingLedgerAccountReference,
	BillingLedgerPosting,
	BillingLedgerPostingEntry,
} from '../../services/ledger/billing-ledger.service';

const KEY_SEPARATOR = '\u0000';

interface BroughtForward {
	cutoff: Date;
	reference: string;
}

interface CarriedBalance {
	account: BillingLedgerAccountReference;
	debitBalance: bigint;
}

interface CarriedGroup {
	blockNumber: bigint | null;
	balances: Map<string, CarriedBalance>;
}

function carriedAccount(
	removed: RemovedLedgerBalance
): BillingLedgerAccountReference {
	return {
		ownerKind: removed.ownerKind,
		ownerReference:
			removed.ownerKind === BillingLedgerOwnerKind.ORGANIZATION
				? BILLING_LEDGER_PURGED_OWNER
				: removed.ownerReference,
		accountCode: removed.accountCode,
	};
}

function later(left: bigint | null, right: string | null): bigint | null {
	if (right === null) return left;
	const block = BigInt(right);
	return left === null || block > left ? block : left;
}

function entries(group: CarriedGroup): BillingLedgerPostingEntry[] {
	return [...group.balances.values()].flatMap(({ account, debitBalance }) =>
		debitBalance === 0n
			? []
			: [
					{
						account,
						side:
							debitBalance > 0n
								? BillingLedgerSide.DEBIT
								: BillingLedgerSide.CREDIT,
						amount: (debitBalance > 0n
							? debitBalance
							: -debitBalance
						).toString(),
					},
				]
	);
}

export function broughtForwardPostings(
	removed: readonly RemovedLedgerBalance[],
	{ cutoff, reference }: BroughtForward
): BillingLedgerPosting[] {
	const groups = new Map<boolean, CarriedGroup>();
	for (const balance of removed) {
		const group = groups.get(balance.onChain) ?? {
			blockNumber: null,
			balances: new Map<string, CarriedBalance>(),
		};
		group.blockNumber = later(group.blockNumber, balance.blockNumber);
		const account = carriedAccount(balance);
		const key = [
			account.ownerKind,
			account.ownerReference,
			account.accountCode,
		].join(KEY_SEPARATOR);
		const carried = group.balances.get(key) ?? { account, debitBalance: 0n };
		carried.debitBalance += BigInt(balance.debitBalance);
		group.balances.set(key, carried);
		groups.set(balance.onChain, group);
	}
	const postings: BillingLedgerPosting[] = [];
	for (const [onChain, group] of groups) {
		const net = [...group.balances.values()].reduce(
			(total, { debitBalance }) => total + debitBalance,
			0n
		);
		if (net !== 0n) {
			throw new Error(
				`Ledger transactions to purge are unbalanced by ${net}; nothing was purged`
			);
		}
		const carried = entries(group);
		if (carried.length === 0) continue;
		postings.push({
			sourceType: BillingLedgerSourceType.BALANCE_BROUGHT_FORWARD,
			sourceReference: [reference, onChain ? 'chain' : 'books'].join(':'),
			descriptionCode: BillingLedgerDescriptionCode.BALANCE_BROUGHT_FORWARD,
			effectiveAt: cutoff,
			metadata: {
				cutoff: cutoff.toISOString(),
				...(group.blockNumber !== null && {
					blockNumber: Number(group.blockNumber),
				}),
			},
			entries: carried,
		});
	}
	return postings;
}
