/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type OfacReport, OfacReportKind } from '@snapflow/api-client';
import * as z from 'zod';
import type { ResourceListSortAccessors } from '#lib/components/resource/resource-list.ts';
import type { ResourceSortState } from '#lib/components/resource/table/resource-table-sort.ts';
import {
	adminSearchField,
	adminSortFields,
	type SortColumn,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';

export const OFAC_REPORT_KIND_LABEL = {
	[OfacReportKind.BlockedInitial]: 'Blocked property (initial)',
	[OfacReportKind.BlockedAnnual]: 'Blocked property (annual)',
	[OfacReportKind.Unblocking]: 'Unblocking',
	[OfacReportKind.Rejected]: 'Rejected transaction',
	[OfacReportKind.InformationLetter]: 'Information letter',
} as const satisfies Record<OfacReportKind, string>;

export const OfacReportFiling = {
	Due: 'due',
	Filed: 'filed',
	Closed: 'closed',
} as const;

export type OfacReportFiling =
	(typeof OfacReportFiling)[keyof typeof OfacReportFiling];

export const OFAC_REPORT_FILING_LABEL = {
	[OfacReportFiling.Due]: 'Due',
	[OfacReportFiling.Filed]: 'Filed',
	[OfacReportFiling.Closed]: 'Not required',
} as const satisfies Record<OfacReportFiling, string>;

export const OFAC_REPORT_FILING_OPTIONS = Object.values(OfacReportFiling).map(
	(filing) => ({ label: OFAC_REPORT_FILING_LABEL[filing], value: filing })
);

export const OFAC_REPORT_KIND_OPTIONS = Object.values(OfacReportKind).map(
	(kind) => ({ label: OFAC_REPORT_KIND_LABEL[kind], value: kind })
);

export function ofacReportFiling(report: OfacReport): OfacReportFiling {
	if (report.filedAt) return OfacReportFiling.Filed;
	return report.closedAt ? OfacReportFiling.Closed : OfacReportFiling.Due;
}

export function ofacReportOpen(report: OfacReport): boolean {
	return ofacReportFiling(report) === OfacReportFiling.Due;
}

export const OFAC_REPORT_SORT_OPTIONS = [
	{ id: 'due', label: 'Due date' },
	{ id: 'created', label: 'Created' },
] as const;

export const OFAC_REPORT_DEFAULT_SORT: ResourceSortState = {
	column: 'due',
	direction: 'asc',
};

export const OFAC_REPORT_SORT_ACCESSORS: ResourceListSortAccessors<
	OfacReport,
	SortColumn<typeof OFAC_REPORT_SORT_OPTIONS>
> = {
	due: (report) => report.dueAt,
	created: (report) => report.createdAt,
};

export const OFAC_REPORT_FILTER_KEYS = ['filing', 'kind'] as const;

export const ofacReportsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['due', 'created']),
	filing: searchParamArray(z.enum(OfacReportFiling)).catch([]),
	kind: searchParamArray(z.enum(OfacReportKind)).catch([]),
});

export function ofacReportOverdue(report: OfacReport, now: number): boolean {
	return ofacReportOpen(report) && Date.parse(report.dueAt) < now;
}

export const OFAC_PAYLOAD_FILE_PREFIX = 'ofac-report';
