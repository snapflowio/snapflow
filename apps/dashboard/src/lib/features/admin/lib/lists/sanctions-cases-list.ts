/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type BlockedPropertyBatch,
	BlockedPropertyBatchKind,
	type SanctionsCase,
	type SanctionsCaseMachines,
	SanctionsCaseSide,
	type SanctionsCaseSource,
	SanctionsCaseStatus,
	SanctionsCaseStrength,
} from '@snapflow/api-client';
import * as z from 'zod';
import {
	SanctionsCaseDecision,
	SanctionsSafeBatch,
} from '#lib/api/admin/sanctions-cases.ts';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import { countryLabel } from '#lib/features/admin/lib/billing-country.ts';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	SANCTIONS_CASE_SIDE_LABEL,
	SANCTIONS_CASE_STATUS_LABEL,
	SANCTIONS_CASE_STRENGTH_LABEL,
	SANCTIONS_LIST_LABEL,
} from '#lib/features/admin/lib/sanctions-labels.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { pluralize } from '#lib/utils/text.ts';

const SOURCE_SEPARATOR = ', ';
const NO_ORGANIZATION_LABEL = 'No account';

export function sanctionsCaseOrganization(
	sanctionsCase: SanctionsCase
): string {
	return (
		sanctionsCase.organizationName ??
		sanctionsCase.organizationId ??
		NO_ORGANIZATION_LABEL
	);
}

export function sanctionsCaseScreenedName(
	sanctionsCase: SanctionsCase
): string | null {
	const { subject } = sanctionsCase;
	return subject?.names[0] ?? subject?.address ?? null;
}

export function sanctionsCaseSearchFields(
	sanctionsCase: SanctionsCase
): string[] {
	const { subject } = sanctionsCase;
	return [
		sanctionsCase.id,
		sanctionsCase.organizationId ?? '',
		sanctionsCase.organizationName ?? '',
		sanctionsCase.subjectId,
		subject?.reference ?? '',
		subject?.address ?? '',
		...(subject?.names ?? []),
		...sanctionsCase.sources.flatMap(({ entryId, listed, matchedName }) => [
			entryId,
			listed?.name ?? '',
			matchedName ?? '',
		]),
	];
}

export function sanctionsMatchKey({
	source,
	entryId,
}: Pick<SanctionsCaseSource, 'source' | 'entryId'>): string {
	return `${source}:${entryId}`;
}

export interface SanctionsCountry {
	code: string;
	label: string;
	shared: boolean;
}

function sanctionsCountries(
	codes: readonly string[],
	shared: readonly string[]
): SanctionsCountry[] {
	return [...new Set(codes)].map((code) => ({
		code,
		label: countryLabel(code),
		shared: shared.includes(code),
	}));
}

export function screenedCountries(
	sanctionsCase: SanctionsCase,
	match: SanctionsCaseSource
): SanctionsCountry[] {
	return sanctionsCountries(
		sanctionsCase.subject?.countries ?? [],
		match.sharedCountries
	);
}

export function listedCountries(
	match: SanctionsCaseSource
): SanctionsCountry[] {
	return sanctionsCountries(
		[
			...(match.listed?.countries ?? []),
			...(match.listed?.nationalities ?? []),
		],
		match.sharedCountries
	);
}

export const SANCTIONS_ALIASES_SHOWN = 12;

export function listedAliases(match: SanctionsCaseSource): {
	shown: string[];
	hidden: number;
} {
	const aliases = [...new Set(match.listed?.aliases ?? [])].toSorted(
		(left, right) =>
			Number(right === match.matchedName) - Number(left === match.matchedName)
	);
	return {
		shown: aliases.slice(0, SANCTIONS_ALIASES_SHOWN),
		hidden: Math.max(0, aliases.length - SANCTIONS_ALIASES_SHOWN),
	};
}

export function organizationHasMachines(
	machines: SanctionsCaseMachines
): boolean {
	return (
		machines.active + machines.held + machines.eraseOrdered + machines.erased >
		0
	);
}

export const SANCTIONS_CASE_SORT_OPTIONS = [
	{ id: 'reviewDue', label: 'Review due' },
	{ id: 'opened', label: 'Opened' },
] as const;

export const SANCTIONS_CASE_SORT_ACCESSORS: ResourceListSortAccessors<
	SanctionsCase,
	SortColumn<typeof SANCTIONS_CASE_SORT_OPTIONS>
> = {
	reviewDue: (sanctionsCase) => sanctionsCase.reviewDueAt,
	opened: (sanctionsCase) => sanctionsCase.openedAt,
};

export const SANCTIONS_CASE_STATUS_OPTIONS = Object.values(
	SanctionsCaseStatus
).map((status) => ({
	label: SANCTIONS_CASE_STATUS_LABEL[status],
	value: status,
}));

export const SANCTIONS_CASE_SIDE_OPTIONS = Object.values(SanctionsCaseSide).map(
	(side) => ({ label: SANCTIONS_CASE_SIDE_LABEL[side], value: side })
);

export const SANCTIONS_CASE_STRENGTH_OPTIONS = Object.values(
	SanctionsCaseStrength
).map((strength) => ({
	label: SANCTIONS_CASE_STRENGTH_LABEL[strength],
	value: strength,
}));

export const SanctionsCaseAppeal = {
	Waiting: 'waiting',
	Answered: 'answered',
	None: 'none',
} as const;

export type SanctionsCaseAppeal =
	(typeof SanctionsCaseAppeal)[keyof typeof SanctionsCaseAppeal];

export const SANCTIONS_CASE_APPEAL_OPTIONS = [
	{ label: 'Waiting for review', value: SanctionsCaseAppeal.Waiting },
	{ label: 'Answered', value: SanctionsCaseAppeal.Answered },
	{ label: 'No appeal', value: SanctionsCaseAppeal.None },
];

export function sanctionsCaseAppeal(
	sanctionsCase: SanctionsCase
): SanctionsCaseAppeal {
	if (sanctionsCase.appeal === null) return SanctionsCaseAppeal.None;
	return sanctionsCase.appeal.decision === null
		? SanctionsCaseAppeal.Waiting
		: SanctionsCaseAppeal.Answered;
}

export const SANCTIONS_CASE_FILTER_KEYS = [
	'status',
	'side',
	'strength',
	'appeal',
] as const;

export const sanctionsCasesSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['reviewDue', 'opened']),
	status: searchParamArray(z.enum(SanctionsCaseStatus)).catch([]),
	side: searchParamArray(z.enum(SanctionsCaseSide)).catch([]),
	strength: searchParamArray(z.enum(SanctionsCaseStrength)).catch([]),
	appeal: searchParamArray(z.enum(SanctionsCaseAppeal)).catch([]),
});

const DECISION_ALLOWED_FROM = {
	[SanctionsCaseDecision.Confirm]: [SanctionsCaseStatus.PendingReview],
	[SanctionsCaseDecision.Clear]: [
		SanctionsCaseStatus.PendingReview,
		SanctionsCaseStatus.Confirmed,
	],
	[SanctionsCaseDecision.Delist]: [
		SanctionsCaseStatus.Confirmed,
		SanctionsCaseStatus.DelistingCandidate,
	],
} as const satisfies Record<
	SanctionsCaseDecision,
	readonly SanctionsCaseStatus[]
>;

const LICENSABLE_STATUSES: readonly SanctionsCaseStatus[] = [
	SanctionsCaseStatus.Confirmed,
	SanctionsCaseStatus.DelistingCandidate,
];

const RELEASABLE_STATUSES: readonly SanctionsCaseStatus[] = [
	SanctionsCaseStatus.Cleared,
	SanctionsCaseStatus.Delisted,
	SanctionsCaseStatus.Licensed,
];

const OPEN_STATUSES: readonly SanctionsCaseStatus[] = [
	SanctionsCaseStatus.PendingReview,
	SanctionsCaseStatus.Confirmed,
	SanctionsCaseStatus.DelistingCandidate,
];

export function decisionAllowed(
	decision: SanctionsCaseDecision,
	sanctionsCase: SanctionsCase
): boolean {
	return (
		DECISION_ALLOWED_FROM[decision] as readonly SanctionsCaseStatus[]
	).includes(sanctionsCase.status);
}

export function licenceAllowed(sanctionsCase: SanctionsCase): boolean {
	return LICENSABLE_STATUSES.includes(sanctionsCase.status);
}

export function isOpenSanctionsCase(sanctionsCase: SanctionsCase): boolean {
	return OPEN_STATUSES.includes(sanctionsCase.status);
}

export function appealRejectable(sanctionsCase: SanctionsCase): boolean {
	return sanctionsCaseAppeal(sanctionsCase) === SanctionsCaseAppeal.Waiting;
}

function unreleasedProperty(sanctionsCase: SanctionsCase): bigint {
	return sanctionsCase.organizationId === null ||
		sanctionsCase.blockedPropertyReleasedAt !== null
		? 0n
		: BigInt(sanctionsCase.blockedPropertyMicroUsd);
}

function untransferredProperty(sanctionsCase: SanctionsCase): bigint {
	return (
		unreleasedProperty(sanctionsCase) -
		BigInt(sanctionsCase.blockedPropertyTransferredMicroUsd)
	);
}

export function transferBatchAvailable(sanctionsCase: SanctionsCase): boolean {
	return untransferredProperty(sanctionsCase) > 0n;
}

export function releaseBatchAvailable(sanctionsCase: SanctionsCase): boolean {
	return (
		RELEASABLE_STATUSES.includes(sanctionsCase.status) &&
		unreleasedProperty(sanctionsCase) > 0n &&
		untransferredProperty(sanctionsCase) <= 0n
	);
}

export function depositReleaseAvailable(sanctionsCase: SanctionsCase): boolean {
	return (
		sanctionsCase.organizationId !== null &&
		RELEASABLE_STATUSES.includes(sanctionsCase.status)
	);
}

export function showsBlockedProperty(sanctionsCase: SanctionsCase): boolean {
	return (
		BigInt(sanctionsCase.blockedPropertyMicroUsd) > 0n ||
		BigInt(sanctionsCase.blockedPropertyTransferredMicroUsd) > 0n ||
		sanctionsCase.blockedPropertyBatchOpen ||
		sanctionsCase.blockedPropertyReleasedAt !== null
	);
}

export function reviewOverdue(
	sanctionsCase: SanctionsCase,
	now: number
): boolean {
	return (
		sanctionsCase.status === SanctionsCaseStatus.PendingReview &&
		Date.parse(sanctionsCase.reviewDueAt) < now
	);
}

export function sanctionsSourcesSummary(sanctionsCase: SanctionsCase): string {
	return [
		...new Set(
			sanctionsCase.sources.map(({ source }) => SANCTIONS_LIST_LABEL[source])
		),
	].join(SOURCE_SEPARATOR);
}

export interface SanctionsDecisionCopy {
	title: string;
	description: string;
	confirmLabel: string;
	destructive: boolean;
}

const CONFIRM_MEASURES =
	'The match is real. Service stays stopped, deposits are denied on-chain and host earnings are blocked. An OFAC report is opened when property is blocked.';
const CONFIRM_NO_MACHINES =
	'The organization has no machine, so nothing is erased.';
const CLEAR_MEASURES =
	'The organization is not the listed party. Service resumes and held payouts continue. Deposits denied on-chain open again only after you download the deposit release batch and the admin Safe runs it. Other open cases of the same person or wallet that rest on the same list entries are cleared with it.';
const CLEAR_ORDERS_WITHDRAWN =
	'Erase orders that a machine has not carried out yet are withdrawn.';
const CLEAR_NOTHING_ERASED = 'No machine has erased its disks for this case.';

function confirmErases(machines: SanctionsCaseMachines): string {
	if (machines.active === 0) return CONFIRM_NO_MACHINES;
	return `The organization has ${pluralize(machines.active, 'machine')} that ${machines.active === 1 ? 'is' : 'are'} not retired. Each one is ordered to erase every workload and volume it holds, the host's own included, as soon as its evacuation has ended. Erased data cannot be recovered. Clearing the case later only withdraws orders that a machine has not carried out yet.`;
}

function clearKeepsErased(machines: SanctionsCaseMachines): string {
	if (machines.erased === 0) return CLEAR_NOTHING_ERASED;
	return `${pluralize(machines.erased, 'machine')} already erased ${machines.erased === 1 ? 'its' : 'their'} disks. That data is gone and clearing the case does not bring it back.`;
}

export function sanctionsDecisionCopy(
	decision: SanctionsCaseDecision,
	sanctionsCase: SanctionsCase
): SanctionsDecisionCopy {
	const { machines, status } = sanctionsCase;
	switch (decision) {
		case SanctionsCaseDecision.Confirm:
			return {
				title: 'Confirm match',
				description: `${CONFIRM_MEASURES} ${confirmErases(machines)}`,
				confirmLabel: 'Confirm match',
				destructive: true,
			};
		case SanctionsCaseDecision.Clear:
			return {
				title: 'Clear case',
				description:
					status === SanctionsCaseStatus.Confirmed
						? `${CLEAR_MEASURES} ${CLEAR_ORDERS_WITHDRAWN} ${clearKeepsErased(machines)}`
						: CLEAR_MEASURES,
				confirmLabel: 'Clear case',
				destructive: false,
			};
		case SanctionsCaseDecision.Delist:
			return {
				title: 'Confirm delisting',
				description:
					'Every list entry behind this case was removed. Service resumes and blocked property can be released. Machines that already erased their disks stay erased.',
				confirmLabel: 'Confirm delisting',
				destructive: false,
			};
		default:
			return decision satisfies never;
	}
}

export const TRANSACTION_HASH_LENGTH = 66;

export const BLOCKED_PROPERTY_BATCH_KIND_LABEL = {
	[BlockedPropertyBatchKind.Transfer]: 'Transfer to the Blocked Property Safe',
	[BlockedPropertyBatchKind.Release]: 'Release to the host',
} as const satisfies Record<BlockedPropertyBatchKind, string>;

export const SAFE_BATCH_FILE_PREFIX = {
	[SanctionsSafeBatch.Transfer]: 'blocked-property-transfer',
	[SanctionsSafeBatch.Release]: 'blocked-property-release',
	[SanctionsSafeBatch.DepositRelease]: 'deposit-release',
} as const satisfies Record<SanctionsSafeBatch, string>;

export function blockedPropertyBatchFileName(
	batch: Pick<BlockedPropertyBatch, 'kind' | 'caseId'>
): string {
	return `${SAFE_BATCH_FILE_PREFIX[batch.kind]}-${batch.caseId}`;
}
