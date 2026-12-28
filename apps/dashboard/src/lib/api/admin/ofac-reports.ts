/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	adminCloseOfacReport,
	adminFileOfacReport,
	adminListOfacReports,
	type CloseOfacReport,
	type FileOfacReport,
} from '@snapflow/api-client';
import { adminListOfacReportsQueryKey } from '@snapflow/api-client/svelte-query';
import { mutationOptions } from '@tanstack/svelte-query';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';

const OFAC_REPORT_PAGE_SIZE = 100;

export interface FileOfacReportInput {
	reportId: string;
	body: FileOfacReport;
}

export interface CloseOfacReportInput {
	reportId: string;
	body: CloseOfacReport;
}

export function adminAllOfacReportsQueryOptions() {
	return allPagesOptions(
		adminListOfacReportsQueryKey(),
		async (cursor, signal) =>
			(
				await adminListOfacReports({
					query: { cursor, limit: OFAC_REPORT_PAGE_SIZE },
					signal,
				})
			).data
	);
}

export function fileOfacReportMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ reportId, body }: FileOfacReportInput) =>
			(await adminFileOfacReport({ path: { reportId }, body })).data,
		meta: {
			success: 'Report marked as filed',
			failure: 'Failed to mark the report as filed',
			invalidates: [adminListOfacReportsQueryKey()],
		},
	});
}

export function closeOfacReportMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ reportId, body }: CloseOfacReportInput) =>
			(await adminCloseOfacReport({ path: { reportId }, body })).data,
		meta: {
			success: 'Report closed as not required',
			failure: 'Failed to close the report',
			invalidates: [adminListOfacReportsQueryKey()],
		},
	});
}
