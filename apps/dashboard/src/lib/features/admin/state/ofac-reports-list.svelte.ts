/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { OfacReport } from '@snapflow/api-client';
import {
	OFAC_ORS_REFERENCE_MAX_LENGTH,
	OFAC_REPORT_CLOSE_NOTE_MAX_LENGTH,
} from '@snapflow/schemas/billing/constants/compliance-text.constants';
import { createMutation, createQuery } from '@tanstack/svelte-query';
import {
	adminAllOfacReportsQueryOptions,
	closeOfacReportMutationOptions,
	fileOfacReportMutationOptions,
} from '#lib/api/admin/ofac-reports.ts';
import { sortRows } from '#lib/components/resource/resource-list.ts';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import { modals } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import AdminReasonModal from '#lib/features/admin/components/shared/admin-reason-modal.svelte';
import { downloadJson } from '#lib/features/admin/lib/json-download.ts';
import { adminFilter } from '#lib/features/admin/lib/lists/admin-filters.ts';
import {
	copyId,
	matchesFilter,
} from '#lib/features/admin/lib/lists/admin-list.ts';
import {
	OFAC_PAYLOAD_FILE_PREFIX,
	OFAC_REPORT_DEFAULT_SORT,
	OFAC_REPORT_FILING_OPTIONS,
	OFAC_REPORT_FILTER_KEYS,
	OFAC_REPORT_KIND_LABEL,
	OFAC_REPORT_KIND_OPTIONS,
	OFAC_REPORT_SORT_ACCESSORS,
	OFAC_REPORT_SORT_OPTIONS,
	ofacReportFiling,
	ofacReportOpen,
	ofacReportsSearchSchema,
} from '#lib/features/admin/lib/lists/ofac-reports-list.ts';
import { AdminListControls } from '#lib/features/admin/state/admin-list-controls.svelte.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';
import Copy from '~icons/keyline-icons/copy-two-tone';
import FileArrowDown from '~icons/keyline-icons/file-arrow-down-two-tone';
import FileCheck from '~icons/keyline-icons/file-check-two-tone';
import FileX from '~icons/keyline-icons/file-x-two-tone';

export class OfacReportsList {
	readonly #params = new SearchParams(ofacReportsSearchSchema);

	readonly controls = new AdminListControls(this.#params, {
		sortOptions: OFAC_REPORT_SORT_OPTIONS,
		filterKeys: OFAC_REPORT_FILTER_KEYS,
		filterFields: () => [
			adminFilter({
				id: 'filing',
				label: 'Filing',
				options: OFAC_REPORT_FILING_OPTIONS,
				values: this.#params.current.filing,
				onChange: (filing) => void this.#params.update({ filing }),
			}),
			adminFilter({
				id: 'kind',
				label: 'Kind',
				options: OFAC_REPORT_KIND_OPTIONS,
				values: this.#params.current.kind,
				onChange: (kind) => void this.#params.update({ kind }),
			}),
		],
	});
	readonly reportsQuery = createQuery(() => adminAllOfacReportsQueryOptions());
	readonly #file = createMutation(() => fileOfacReportMutationOptions());
	readonly #close = createMutation(() => closeOfacReportMutationOptions());

	readonly #allReports: readonly OfacReport[] = $derived.by(
		() => this.reportsQuery.data ?? []
	);
	readonly #reportsById = $derived.by(
		() => new Map(this.#allReports.map((report) => [report.id, report]))
	);
	readonly reports: readonly OfacReport[] = $derived.by(() =>
		sortRows(
			this.#allReports.filter(
				(report) =>
					matchesSearch(this.controls.search.value, [
						report.id,
						report.caseId ?? '',
						report.orsReference ?? '',
						OFAC_REPORT_KIND_LABEL[report.kind],
					]) &&
					matchesFilter(
						this.#params.current.filing,
						ofacReportFiling(report)
					) &&
					matchesFilter(this.#params.current.kind, report.kind)
			),
			this.controls.sort ?? OFAC_REPORT_DEFAULT_SORT,
			OFAC_REPORT_SORT_ACCESSORS
		)
	);

	readonly panel = new OpenRowParam(
		() => this.reports,
		(report) => report.id
	);

	reportActions = (report: OfacReport): ResourceRowAction[] => [
		{
			icon: FileCheck,
			label: 'Mark filed',
			onSelect: () => this.markFiled(report),
			visible: ofacReportOpen(report),
		},
		{
			icon: FileX,
			label: 'Close as not required',
			onSelect: () => this.close(report),
			visible: ofacReportOpen(report),
		},
		{
			icon: FileArrowDown,
			label: 'Download payload',
			onSelect: () => this.downloadPayload(report),
		},
		{
			icon: Copy,
			label: 'Copy case ID',
			onSelect: () => {
				if (report.caseId !== null) copyId(report.caseId);
			},
			visible: report.caseId !== null,
		},
	];

	reportRowActions = (reportId: string): ResourceRowAction[] => {
		const report = this.#reportsById.get(reportId);
		return report ? this.reportActions(report) : [];
	};

	downloadPayload = (report: OfacReport): void => {
		downloadJson(report.payload, `${OFAC_PAYLOAD_FILE_PREFIX}-${report.id}`);
	};

	markFiled = (report: OfacReport): void => {
		void modals.open(AdminReasonModal, {
			title: 'Mark report filed',
			description: `File the ${OFAC_REPORT_KIND_LABEL[report.kind].toLowerCase()} report in the OFAC Reporting System, then enter the reference it gave the filing.`,
			label: 'ORS reference',
			placeholder: 'Reference from the OFAC Reporting System',
			confirmLabel: 'Mark filed',
			maxLength: OFAC_ORS_REFERENCE_MAX_LENGTH,
			onSubmit: (orsReference: string) =>
				this.#file.mutateAsync({
					reportId: report.id,
					body: { orsReference },
				}),
		});
	};

	close = (report: OfacReport): void => {
		void modals.open(AdminReasonModal, {
			title: 'Close report as not required',
			description: `Close the ${OFAC_REPORT_KIND_LABEL[report.kind].toLowerCase()} report without filing it, for example when nothing was blocked in the end. The note is kept with the report.`,
			label: 'Note',
			placeholder: 'Why no filing is required',
			confirmLabel: 'Close report',
			destructive: true,
			maxLength: OFAC_REPORT_CLOSE_NOTE_MAX_LENGTH,
			onSubmit: (note: string) =>
				this.#close.mutateAsync({ reportId: report.id, body: { note } }),
		});
	};
}
