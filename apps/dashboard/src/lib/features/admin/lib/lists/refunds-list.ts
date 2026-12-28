/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CancelCustomerRefund,
	type CreateCustomerRefund,
	type CustomerRefund,
	CustomerRefundReason,
	CustomerRefundRemedy,
	CustomerRefundStatus,
} from '@snapflow/api-client';
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import * as z from 'zod';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { textLines } from '#lib/utils/text.ts';
import { usdInputToMicroUsd } from '#lib/utils/usd.ts';

export const REFUND_REASON_LABEL = {
	[CustomerRefundReason.FailedSupply]: 'Failed supply',
	[CustomerRefundReason.MeteringError]: 'Metering error',
	[CustomerRefundReason.Goodwill]: 'Goodwill',
	[CustomerRefundReason.FraudVictim]: 'Fraud victim',
	[CustomerRefundReason.ConsumerWithdrawal]: 'Consumer withdrawal',
} as const satisfies Record<CustomerRefundReason, string>;

export const REFUND_REMEDY_LABEL = {
	[CustomerRefundRemedy.Refund]: 'Refund to the team wallet',
	[CustomerRefundRemedy.Credit]: 'Credit on the next charges',
} as const satisfies Record<CustomerRefundRemedy, string>;

export const REFUND_STATUS_LABEL = {
	[CustomerRefundStatus.AwaitingTreasury]: 'Awaiting treasury',
	[CustomerRefundStatus.Paid]: 'Paid',
	[CustomerRefundStatus.Blocked]: 'Blocked',
	[CustomerRefundStatus.Cancelled]: 'Cancelled',
} as const satisfies Record<CustomerRefundStatus, string>;

export const REFUND_REASON_OPTIONS: ChipOption<CustomerRefundReason>[] =
	Object.values(CustomerRefundReason).map((reason) => ({
		label: REFUND_REASON_LABEL[reason],
		value: reason,
	}));

export const REFUND_REMEDY_OPTIONS: ChipOption<CustomerRefundRemedy>[] =
	Object.values(CustomerRefundRemedy).map((remedy) => ({
		label: REFUND_REMEDY_LABEL[remedy],
		value: remedy,
	}));

export const REFUND_STATUS_OPTIONS = Object.values(CustomerRefundStatus).map(
	(status) => ({ label: REFUND_STATUS_LABEL[status], value: status })
);

export const REFUND_SORT_OPTIONS = [
	{ id: 'created', label: 'Created' },
	{ id: 'amount', label: 'Amount' },
] as const;

export const REFUND_SORT_ACCESSORS: ResourceListSortAccessors<
	CustomerRefund,
	SortColumn<typeof REFUND_SORT_OPTIONS>
> = {
	created: (refund) => refund.createdAt,
	amount: (refund) => BigInt(refund.amountMicroUsd),
};

export const REFUND_FILTER_KEYS = ['status'] as const;

export const refundsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['created', 'amount']),
	status: searchParamArray(z.enum(CustomerRefundStatus)).catch([]),
});

export function refundCancellable(refund: CustomerRefund): boolean {
	return refund.status === CustomerRefundStatus.AwaitingTreasury;
}

export const SafeBatchProposal = {
	Unanswered: '',
	NeverProposed: 'never_proposed',
	Proposed: 'proposed',
} as const;

export type SafeBatchProposal =
	(typeof SafeBatchProposal)[keyof typeof SafeBatchProposal];

export const SAFE_BATCH_PROPOSAL_OPTIONS: ChipOption<SafeBatchProposal>[] = [
	{
		label: 'No, the batch was never proposed',
		value: SafeBatchProposal.NeverProposed,
	},
	{
		label: 'Yes, it was proposed on the treasury Safe',
		value: SafeBatchProposal.Proposed,
	},
];

const PROPOSAL_REQUIRED = 'Say whether the batch was proposed on the Safe';
const NONCE_INVALID =
	'Enter the nonce the batch was proposed with, a whole number';
const SAFE_NONCE_PATTERN = /^\d+$/;

export interface CancelRefundValues {
	proposal: SafeBatchProposal;
	safeNonce: string;
}

export const EMPTY_REFUND_CANCELLATION: CancelRefundValues = {
	proposal: SafeBatchProposal.Unanswered,
	safeNonce: '',
};

export const cancelRefundSchema = z
	.object({
		proposal: z.enum(SafeBatchProposal),
		safeNonce: z.string(),
	})
	.refine(({ proposal }) => proposal !== SafeBatchProposal.Unanswered, {
		message: PROPOSAL_REQUIRED,
		path: ['proposal'],
	})
	.refine(
		({ proposal, safeNonce }) =>
			proposal !== SafeBatchProposal.Proposed ||
			(SAFE_NONCE_PATTERN.test(safeNonce.trim()) &&
				Number.isSafeInteger(Number(safeNonce.trim()))),
		{ message: NONCE_INVALID, path: ['safeNonce'] }
	);

export function toCancelCustomerRefund(
	values: CancelRefundValues
): CancelCustomerRefund {
	return {
		safeNonce:
			values.proposal === SafeBatchProposal.Proposed
				? Number(values.safeNonce.trim())
				: null,
	};
}

const CHARGES_OR_AMOUNT = 'Enter the charges, an amount, or both';
const AMOUNT_INVALID = 'Enter an amount in USD above zero, for example 12.50';
const ORGANIZATION_INVALID = 'Enter the ID of the organization';
const NOTE_REQUIRED = 'A note is required';
const CHARGE_IDS_INVALID = 'Enter one charge ID per line';

export interface CreateRefundValues {
	organizationId: string;
	chargeIds: string;
	amountUsd: string;
	reason: CustomerRefundReason;
	remedy: CustomerRefundRemedy;
	note: string;
}

export const EMPTY_REFUND: CreateRefundValues = {
	organizationId: '',
	chargeIds: '',
	amountUsd: '',
	reason: CustomerRefundReason.FailedSupply,
	remedy: CustomerRefundRemedy.Refund,
	note: '',
};

export const createRefundSchema = z
	.object({
		organizationId: z.string().trim().pipe(z.uuid(ORGANIZATION_INVALID)),
		chargeIds: z
			.string()
			.refine(
				(value) =>
					textLines(value).every((line) => z.uuid().safeParse(line).success),
				CHARGE_IDS_INVALID
			),
		amountUsd: z
			.string()
			.refine(
				(value) => !value.trim() || usdInputToMicroUsd(value) !== null,
				AMOUNT_INVALID
			),
		reason: z.enum(CustomerRefundReason),
		remedy: z.enum(CustomerRefundRemedy),
		note: z.string().trim().min(1, NOTE_REQUIRED).max(ADMIN_NOTE_MAX_LENGTH),
	})
	.refine(
		(values) =>
			textLines(values.chargeIds).length > 0 || values.amountUsd.trim() !== '',
		{ message: CHARGES_OR_AMOUNT, path: ['amountUsd'] }
	);

export function toCreateCustomerRefund(
	values: CreateRefundValues
): CreateCustomerRefund {
	const chargeIds = textLines(values.chargeIds);
	const amountMicroUsd = values.amountUsd.trim()
		? (usdInputToMicroUsd(values.amountUsd) ?? undefined)
		: undefined;
	return {
		organizationId: values.organizationId.trim(),
		reason: values.reason,
		remedy: values.remedy,
		note: values.note.trim(),
		...(chargeIds.length > 0 ? { chargeIds } : {}),
		...(amountMicroUsd ? { amountMicroUsd } : {}),
	};
}

export const REFUND_SAFE_BATCH_FILE_PREFIX = 'refund';
