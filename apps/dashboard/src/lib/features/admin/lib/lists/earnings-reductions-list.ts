/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AdminEarningsReduction,
	type AdminHostKey,
	type CreateEarningsReduction,
	EarningsReductionReason,
	EarningsReductionStatus,
} from '@snapflow/api-client';
import { ADMIN_NOTE_MAX_LENGTH } from '@snapflow/schemas/billing/constants/admin-note.constants';
import * as z from 'zod';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import {
	adminSearchField,
	adminSearchHref,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { openRowHref } from '#lib/routing/open-row-param.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { usdInputToMicroUsd } from '#lib/utils/usd.ts';

export const REDUCTION_NOTE_MAX_LENGTH = ADMIN_NOTE_MAX_LENGTH;

export function sanctionsCaseHref(sanctionsCaseId: string): string {
	return openRowHref(Path.ADMIN_SANCTIONS_CASES, sanctionsCaseId);
}

export function organizationReductionsHref(organizationId: string): string {
	return adminSearchHref(Path.ADMIN_EARNINGS_REDUCTIONS, organizationId);
}

export const REDUCTION_REASON_LABEL = {
	[EarningsReductionReason.FailedSupply]: 'Failed supply',
	[EarningsReductionReason.Fraud]: 'Fraud',
	[EarningsReductionReason.PaymentReversed]: 'Payment reversed',
	[EarningsReductionReason.MeteringError]: 'Metering error',
	[EarningsReductionReason.SanctionsBlock]: 'Sanctions block',
} as const satisfies Record<EarningsReductionReason, string>;

export const REDUCTION_STATUS_LABEL = {
	[EarningsReductionStatus.Queued]: 'Queued',
	[EarningsReductionStatus.Settled]: 'Settled',
	[EarningsReductionStatus.CarriedOver]: 'Carried over',
} as const satisfies Record<EarningsReductionStatus, string>;

export const REDUCTION_STATUS_STATE = {
	[EarningsReductionStatus.Queued]: 'pending',
	[EarningsReductionStatus.Settled]: 'resolved',
	[EarningsReductionStatus.CarriedOver]: 'deferred',
} as const satisfies Record<EarningsReductionStatus, string>;

export const REDUCTION_REASON_OPTIONS: ChipOption<EarningsReductionReason>[] =
	Object.values(EarningsReductionReason).map((reason) => ({
		label: REDUCTION_REASON_LABEL[reason],
		value: reason,
	}));

export const REDUCTION_STATUS_OPTIONS = Object.values(
	EarningsReductionStatus
).map((status) => ({ label: REDUCTION_STATUS_LABEL[status], value: status }));

export const REDUCTION_SORT_OPTIONS = [
	{ id: 'created', label: 'Created' },
	{ id: 'requested', label: 'Requested' },
] as const;

export const REDUCTION_SORT_ACCESSORS: ResourceListSortAccessors<
	AdminEarningsReduction,
	SortColumn<typeof REDUCTION_SORT_OPTIONS>
> = {
	created: (reduction) => reduction.createdAt,
	requested: (reduction) => BigInt(reduction.requestedMicroUsd),
};

export const REDUCTION_FILTER_KEYS = ['status', 'reason'] as const;

export const earningsReductionsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['created', 'requested']),
	status: searchParamArray(z.enum(EarningsReductionStatus)).catch([]),
	reason: searchParamArray(z.enum(EarningsReductionReason)).catch([]),
});

const RETIRED_KEY_NOTE = 'retired key';

export function hostKeyOptions(keys: readonly AdminHostKey[]): ChipOption[] {
	return keys.map((key) => ({
		value: key.address,
		label: key.machineName,
		description: key.retiredAt
			? `${key.address}, ${RETIRED_KEY_NOTE}`
			: key.address,
		searchTerms: [key.address, key.machineId],
	}));
}

const ORGANIZATION_REQUIRED = 'Choose the host organization';
const MACHINE_REQUIRED = 'Choose the machine whose earnings are reduced';
const AMOUNT_INVALID = 'Enter an amount in USD above zero, for example 12.50';
const NOTE_REQUIRED = 'A note is required';
const SANCTIONS_CASE_REQUIRED =
	'Enter the ID of the sanctions case that holds the blocked property';
const SANCTIONS_CASE_FIELD = 'sanctionsCaseId';

export const reduceEarningsSchema = z
	.object({
		organizationId: z.uuid(ORGANIZATION_REQUIRED),
		hostAddress: z.string().min(1, MACHINE_REQUIRED),
		amountUsd: z
			.string()
			.refine((value) => usdInputToMicroUsd(value) !== null, AMOUNT_INVALID),
		reason: z.enum(EarningsReductionReason),
		sanctionsCaseId: z.string().trim(),
		note: z
			.string()
			.trim()
			.min(1, NOTE_REQUIRED)
			.max(REDUCTION_NOTE_MAX_LENGTH),
	})
	.refine(
		({ reason, sanctionsCaseId }) =>
			reason !== EarningsReductionReason.SanctionsBlock ||
			z.uuid().safeParse(sanctionsCaseId).success,
		{ message: SANCTIONS_CASE_REQUIRED, path: [SANCTIONS_CASE_FIELD] }
	);

export type ReduceEarningsValues = z.input<typeof reduceEarningsSchema>;

export const EMPTY_REDUCTION: ReduceEarningsValues = {
	organizationId: '',
	hostAddress: '',
	amountUsd: '',
	reason: EarningsReductionReason.FailedSupply,
	sanctionsCaseId: '',
	note: '',
};

export function isSanctionsBlock(reason: EarningsReductionReason): boolean {
	return reason === EarningsReductionReason.SanctionsBlock;
}

export function toCreateEarningsReduction(
	values: ReduceEarningsValues
): CreateEarningsReduction {
	return {
		hostAddress: values.hostAddress,
		amountMicroUsd: usdInputToMicroUsd(values.amountUsd) ?? '',
		reason: values.reason,
		note: values.note.trim(),
		...(isSanctionsBlock(values.reason)
			? { sanctionsCaseId: values.sanctionsCaseId.trim() }
			: {}),
	};
}

export const REDUCTION_CONSEQUENCE = {
	offset: [
		'The amount is taken from the earnings this machine still has locked on chain.',
		'If less is locked when the transaction is sent, only what is locked is taken.',
		"What locked earnings cannot cover is carried over and taken from the host's next earnings.",
	],
	sanctionsBlock: [
		'The amount is taken from the earnings this machine still has locked on chain and counted as blocked property on the sanctions case.',
		'If less is locked when the transaction is sent, only what is locked is taken.',
		'Nothing is carried over to later earnings for a sanctions block.',
	],
} as const;

export function reductionConsequence(
	reason: EarningsReductionReason
): readonly string[] {
	return isSanctionsBlock(reason)
		? REDUCTION_CONSEQUENCE.sanctionsBlock
		: REDUCTION_CONSEQUENCE.offset;
}
