/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type AbuseCase,
	type AbuseCaseListItem,
	AbuseCaseStatus,
	type AbuseFinding,
	AbuseSignalSeverity,
	WorkloadOwnerKind,
} from '@snapflow/api-client';
import * as z from 'zod';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { ABUSE_SIGNAL_LABEL } from '#lib/features/abuse/lib/abuse-appeal.ts';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { titleCase } from '#lib/utils/text.ts';

export const ABUSE_CASE_OWNER_LABEL = {
	[WorkloadOwnerKind.Sandbox]: 'Sandbox',
	[WorkloadOwnerKind.Service]: 'Service',
	[WorkloadOwnerKind.Preview]: 'Preview',
	[WorkloadOwnerKind.Build]: 'Build',
	[WorkloadOwnerKind.SpotCheck]: 'Spot check',
} as const satisfies Record<WorkloadOwnerKind, string>;

const HARD_SIGNAL_SUFFIX = ' (hard)';
const FINDING_SEPARATOR = ', ';
const MANUAL_CASE_LABEL = 'Manual';
const DETECTOR_CASE_LABEL = 'Detector';

export function findingLabel(finding: AbuseFinding): string {
	const label = `${ABUSE_SIGNAL_LABEL[finding.kind]} ×${finding.count}`;
	return finding.severity === AbuseSignalSeverity.Hard
		? `${label}${HARD_SIGNAL_SUFFIX}`
		: label;
}

export function findingsSummary(abuseCase: AbuseCase): string {
	return abuseCase.findings.map(findingLabel).join(FINDING_SEPARATOR);
}

export function abuseCaseOpenedBy(abuseCase: AbuseCase): string {
	return abuseCase.manual ? MANUAL_CASE_LABEL : DETECTOR_CASE_LABEL;
}

export function abuseCaseOwner({ ownerKind, ownerId }: AbuseCase): string {
	return `${ABUSE_CASE_OWNER_LABEL[ownerKind]} ${ownerId}`;
}

export function isOpenCase(abuseCase: AbuseCase): boolean {
	return abuseCase.status !== AbuseCaseStatus.Resolved;
}

export const ABUSE_CASE_SORT_OPTIONS = [
	{ id: 'lastSeen', label: 'Last seen' },
	{ id: 'firstSeen', label: 'First seen' },
] as const;

export const ABUSE_CASE_SORT_ACCESSORS: ResourceListSortAccessors<
	AbuseCaseListItem,
	SortColumn<typeof ABUSE_CASE_SORT_OPTIONS>
> = {
	lastSeen: (abuseCase) => abuseCase.lastSeenAt,
	firstSeen: (abuseCase) => abuseCase.firstSeenAt,
};

export const ABUSE_CASE_STATUS_OPTIONS = Object.values(AbuseCaseStatus).map(
	(status) => ({ label: titleCase(status), value: status })
);

export const AbuseCaseAppealFilter = {
	Pending: 'pending',
} as const;

export type AbuseCaseAppealFilter =
	(typeof AbuseCaseAppealFilter)[keyof typeof AbuseCaseAppealFilter];

export const ABUSE_CASE_APPEAL_OPTIONS = [
	{ label: 'Pending', value: AbuseCaseAppealFilter.Pending },
];

export function abuseCaseAppealState(
	abuseCase: AbuseCaseListItem
): AbuseCaseAppealFilter | null {
	return abuseCase.appealPendingSince ? AbuseCaseAppealFilter.Pending : null;
}

export const ABUSE_CASE_FILTER_KEYS = ['status', 'appeal'] as const;

export const abuseCasesSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['lastSeen', 'firstSeen']),
	status: searchParamArray(z.enum(AbuseCaseStatus)).catch([]),
	appeal: searchParamArray(z.enum(AbuseCaseAppealFilter)).catch([]),
});

export function resolveAbuseCaseCopy(abuseCase: AbuseCase): ConfirmCopy {
	return {
		title: 'Resolve abuse case',
		text: [
			'Resolve the case of ',
			{ text: abuseCaseOwner(abuseCase), bold: true },
			'? ',
			{
				text: 'Its throttle is released and the abuse suspension of its organization is lifted.',
				error: true,
			},
		],
		confirmLabel: 'Resolve abuse case',
	};
}
