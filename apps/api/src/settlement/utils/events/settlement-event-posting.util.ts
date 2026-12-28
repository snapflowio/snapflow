/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { ReductionReason } from '@snapflow/contracts/payouts';
import {
	BILLING_LEDGER_PLATFORM_OWNER,
	BillingLedgerAccountCode,
	BillingLedgerDescriptionCode,
	BillingLedgerSide,
	BillingLedgerSourceType,
} from '../../../billing/constants/billing.constants';
import type {
	BillingLedgerAccountReference,
	BillingLedgerPosting,
} from '../../../billing/services/ledger/billing-ledger.service';
import {
	escrowCustomerFreeAccount,
	escrowCustomerPendingAccount,
	escrowMemoContraAccount,
	platformAccount,
	receivableUncollectedAccount,
	supplierAccruedAccount,
	supplierPostedAccount,
} from '../../../billing/utils/ledger/billing-ledger-accounts.util';
import { LedgerPostingBuilder } from '../../../billing/utils/ledger/ledger-posting-builder.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import type { SettlementEvent } from '../../entities/events/settlement-event.entity';
import { EscrowBucket } from '../../enums/escrow/escrow-bucket.enum';
import { SettlementContract } from '../../enums/settlement-contract.enum';
import type { EscrowEventKind } from '../../types/escrow.types';
import { escrowSourceReference } from '../escrow/escrow-event-record.util';

export const UNATTRIBUTED_LEDGER_OWNER = 'unattributed';

const REVERSAL_REFERENCE_SUFFIX = 'reversal';

export type PostableSettlementEvent = Pick<
	SettlementEvent,
	| 'chainId'
	| 'contract'
	| 'transactionHash'
	| 'logIndex'
	| 'blockNumber'
	| 'blockHash'
	| 'blockTimestamp'
	| 'kind'
	| 'args'
	| 'movements'
	| 'customerOrganizationId'
	| 'hostOrganizationId'
>;

const PostingParty = {
	CUSTOMER: 'customer',
	HOST: 'host',
	PLATFORM: 'platform',
} as const;

type PostingParty = (typeof PostingParty)[keyof typeof PostingParty];

interface PostingRule {
	party: PostingParty;
	amount: MicroUsd;
	sourceType: string;
	descriptionCode: string;
	post: (posting: LedgerPostingBuilder, owner: string) => void;
}

export const CUSTOMER_POSTED_EVENTS = [
	'Deposited',
	'WithdrawalRequested',
	'WithdrawalCancelled',
	'Withdrawn',
	'Claimed',
] as const satisfies readonly EscrowEventKind[];

export const HOST_POSTED_EVENTS = [
	'PostingRecorded',
	'EarningsReduced',
	'HostWithdrawn',
	'RelayFeePaid',
] as const satisfies readonly EscrowEventKind[];

export const AWAITING_POSTING = {
	processedAt: null,
	$or: [
		{
			kind: { $in: [...CUSTOMER_POSTED_EVENTS] },
			customerOrganizationId: { $ne: null },
		},
		{
			kind: { $in: [...HOST_POSTED_EVENTS] },
			hostOrganizationId: { $ne: null },
		},
		{ kind: { $nin: [...CUSTOMER_POSTED_EVENTS, ...HOST_POSTED_EVENTS] } },
	],
} satisfies FilterQuery<SettlementEvent>;

const PAYOUTS_POOL = platformAccount(BillingLedgerAccountCode.PAYOUTS_POOL);

const MEMO_CONTRA = escrowMemoContraAccount();

const CUSTOMER_BUCKET_ACCOUNT = {
	[EscrowBucket.FREE]: escrowCustomerFreeAccount,
	[EscrowBucket.PENDING]: escrowCustomerPendingAccount,
} as const satisfies Partial<
	Record<
		EscrowBucket,
		(organizationId: string) => BillingLedgerAccountReference
	>
>;

function amountArg(event: PostableSettlementEvent, name: string): MicroUsd {
	const value = event.args[name];
	if (value === undefined) {
		throw new Error(
			`Settlement event ${escrowSourceReference(event)} has no ${name}`
		);
	}
	return MicroUsd.parse(value);
}

function customerBucketAccount(
	bucket: EscrowBucket,
	organizationId: string
): BillingLedgerAccountReference {
	if (bucket === EscrowBucket.EXTERNAL) {
		throw new Error('An external escrow bucket has no customer account');
	}
	return CUSTOMER_BUCKET_ACCOUNT[bucket](organizationId);
}

function customerRule(
	sourceType: string,
	descriptionCode: string,
	amount: MicroUsd,
	post: PostingRule['post']
): PostingRule {
	return {
		party: PostingParty.CUSTOMER,
		amount,
		sourceType,
		descriptionCode,
		post,
	};
}

function hostWithdrawalRule(amount: MicroUsd): PostingRule {
	return {
		party: PostingParty.HOST,
		amount,
		sourceType: BillingLedgerSourceType.HOST_WITHDRAWAL,
		descriptionCode: BillingLedgerDescriptionCode.HOST_WITHDRAWN,
		post: (posting, host) =>
			posting
				.debit(supplierPostedAccount(host), amount)
				.credit(PAYOUTS_POOL, amount),
	};
}

function escrowRule(event: PostableSettlementEvent): PostingRule | null {
	switch (event.kind) {
		case 'Deposited': {
			const amount = amountArg(event, 'amount');
			return customerRule(
				BillingLedgerSourceType.ESCROW_DEPOSIT,
				BillingLedgerDescriptionCode.ESCROW_DEPOSITED,
				amount,
				(posting, customer) =>
					posting
						.debit(escrowCustomerFreeAccount(customer), amount)
						.credit(MEMO_CONTRA, amount)
			);
		}
		case 'WithdrawalRequested': {
			const amount = amountArg(event, 'amount');
			return customerRule(
				BillingLedgerSourceType.ESCROW_WITHDRAWAL_REQUEST,
				BillingLedgerDescriptionCode.ESCROW_WITHDRAWAL_REQUESTED,
				amount,
				(posting, customer) =>
					posting
						.debit(escrowCustomerPendingAccount(customer), amount)
						.credit(escrowCustomerFreeAccount(customer), amount)
			);
		}
		case 'WithdrawalCancelled': {
			const amount = amountArg(event, 'amount');
			return customerRule(
				BillingLedgerSourceType.ESCROW_WITHDRAWAL_REQUEST,
				BillingLedgerDescriptionCode.ESCROW_WITHDRAWAL_CANCELLED,
				amount,
				(posting, customer) =>
					posting
						.debit(escrowCustomerFreeAccount(customer), amount)
						.credit(escrowCustomerPendingAccount(customer), amount)
			);
		}
		case 'Withdrawn': {
			const amount = amountArg(event, 'amount');
			return customerRule(
				BillingLedgerSourceType.ESCROW_WITHDRAWAL,
				BillingLedgerDescriptionCode.ESCROW_WITHDRAWN,
				amount,
				(posting, customer) =>
					posting
						.debit(MEMO_CONTRA, amount)
						.credit(escrowCustomerPendingAccount(customer), amount)
			);
		}
		case 'Claimed': {
			const amount = amountArg(event, 'amount');
			return customerRule(
				BillingLedgerSourceType.ESCROW_CLAIM,
				BillingLedgerDescriptionCode.ESCROW_CLAIMED,
				amount,
				(posting, customer) => {
					posting
						.debit(PAYOUTS_POOL, amount)
						.credit(receivableUncollectedAccount(customer), amount);
					for (const move of event.movements) {
						const moved = MicroUsd.parse(move.amount);
						posting
							.debit(MEMO_CONTRA, moved)
							.credit(customerBucketAccount(move.from, customer), moved);
					}
				}
			);
		}
		default:
			return null;
	}
}

function payoutsRule(event: PostableSettlementEvent): PostingRule | null {
	switch (event.kind) {
		case 'PostingRecorded': {
			const amount = amountArg(event, 'amount');
			return {
				party: PostingParty.HOST,
				amount,
				sourceType: BillingLedgerSourceType.EARNINGS_POSTING,
				descriptionCode: BillingLedgerDescriptionCode.EARNINGS_POSTED,
				post: (posting, host) =>
					posting
						.debit(supplierAccruedAccount(host), amount)
						.credit(supplierPostedAccount(host), amount),
			};
		}
		case 'EarningsReduced': {
			const amount = amountArg(event, 'amount');
			const blocked =
				Number(event.args.reason) === ReductionReason.SanctionsBlock;
			return {
				party: PostingParty.HOST,
				amount,
				sourceType: blocked
					? BillingLedgerSourceType.BLOCKED_PROPERTY
					: BillingLedgerSourceType.EARNINGS_REDUCTION,
				descriptionCode: blocked
					? BillingLedgerDescriptionCode.PROPERTY_BLOCKED
					: BillingLedgerDescriptionCode.EARNINGS_REDUCED,
				post: (posting, host) =>
					posting
						.debit(supplierPostedAccount(host), amount)
						.credit(
							platformAccount(
								blocked
									? BillingLedgerAccountCode.BLOCKED_PROPERTY_PAYABLE
									: BillingLedgerAccountCode.SUPPLIER_COST
							),
							amount
						),
			};
		}
		case 'HostWithdrawn':
			return hostWithdrawalRule(amountArg(event, 'amount'));
		case 'RelayFeePaid':
			return hostWithdrawalRule(amountArg(event, 'fee'));
		case 'MarginWithdrawn': {
			const amount = amountArg(event, 'amount');
			return {
				party: PostingParty.PLATFORM,
				amount,
				sourceType: BillingLedgerSourceType.MARGIN_WITHDRAWAL,
				descriptionCode: BillingLedgerDescriptionCode.MARGIN_WITHDRAWN,
				post: (posting) =>
					posting
						.debit(
							platformAccount(BillingLedgerAccountCode.TREASURY_WALLET),
							amount
						)
						.credit(PAYOUTS_POOL, amount),
			};
		}
		default:
			return null;
	}
}

function contractRule(event: PostableSettlementEvent): PostingRule | null {
	switch (event.contract) {
		case SettlementContract.ESCROW:
			return escrowRule(event);
		case SettlementContract.PAYOUTS:
			return payoutsRule(event);
		default:
			return null;
	}
}

function postingRule(event: PostableSettlementEvent): PostingRule | null {
	const rule = contractRule(event);
	return rule?.amount.isPositive() ? rule : null;
}

export function movesLedger(event: PostableSettlementEvent): boolean {
	return postingRule(event) !== null;
}

function partyOwner(
	event: PostableSettlementEvent,
	party: PostingParty
): string | null {
	switch (party) {
		case PostingParty.CUSTOMER:
			return event.customerOrganizationId;
		case PostingParty.HOST:
			return event.hostOrganizationId;
		case PostingParty.PLATFORM:
			return BILLING_LEDGER_PLATFORM_OWNER;
	}
}

export interface SettlementBlockBounds {
	finalizedBlock: number;
	safeBlock: number;
}

export interface SettlementFinality {
	largeDepositMicroUsd: bigint;
	bounds: SettlementBlockBounds | null;
}

function settled(
	event: PostableSettlementEvent,
	{ largeDepositMicroUsd, bounds }: SettlementFinality
): boolean {
	if (event.kind !== 'Deposited') {
		return bounds !== null && event.blockNumber <= bounds.safeBlock;
	}
	return (
		amountArg(event, 'amount').toBigInt() < largeDepositMicroUsd ||
		(bounds !== null && event.blockNumber <= bounds.finalizedBlock)
	);
}

export function settlementEventPostable(
	event: PostableSettlementEvent,
	finality: SettlementFinality
): boolean {
	const rule = postingRule(event);
	return (
		rule !== null &&
		settled(event, finality) &&
		partyOwner(event, rule.party) !== null
	);
}

function buildPosting(
	event: PostableSettlementEvent,
	rule: PostingRule,
	owner: string
): BillingLedgerPosting {
	const posting = LedgerPostingBuilder.for({
		sourceType: rule.sourceType,
		descriptionCode: rule.descriptionCode,
		sourceReference: escrowSourceReference(event),
		effectiveAt: event.blockTimestamp,
		metadata: {
			kind: event.kind,
			contract: event.contract,
			chainId: event.chainId,
			transactionHash: event.transactionHash,
			logIndex: event.logIndex,
			blockNumber: event.blockNumber,
			customerOrganizationId: event.customerOrganizationId,
			hostOrganizationId: event.hostOrganizationId,
		},
	});
	rule.post(posting, owner);
	return posting.build();
}

export function settlementEventPosting(
	event: PostableSettlementEvent
): BillingLedgerPosting {
	const rule = postingRule(event);
	const owner = rule ? partyOwner(event, rule.party) : null;
	if (rule === null || owner === null) {
		throw new Error(
			`Settlement event ${escrowSourceReference(event)} cannot be posted`
		);
	}
	return buildPosting(event, rule, owner);
}

export function settlementEventReversal(
	event: PostableSettlementEvent
): BillingLedgerPosting {
	const posting = settlementEventPosting(event);
	return {
		...posting,
		sourceReference: `${posting.sourceReference}:${REVERSAL_REFERENCE_SUFFIX}`,
		entries: posting.entries.map((entry) => ({
			...entry,
			side:
				entry.side === BillingLedgerSide.DEBIT
					? BillingLedgerSide.CREDIT
					: BillingLedgerSide.DEBIT,
		})),
	};
}

export function settlementEventEffect(
	event: PostableSettlementEvent
): BillingLedgerPosting | null {
	const rule = postingRule(event);
	if (rule === null) return null;
	return buildPosting(
		event,
		rule,
		partyOwner(event, rule.party) ?? UNATTRIBUTED_LEDGER_OWNER
	);
}
