/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	exportAccountData,
	exportOrganizationData,
} from '@snapflow/api-client';
import { mutationOptions } from '@tanstack/svelte-query';
import { downloadFetch } from '#lib/api/client/api-client.ts';
import { attachmentFilename, downloadFile } from '#lib/utils/download-file.ts';

const EXPORT_FALLBACK_FILENAME = 'snapflow-export.json';

export function accountExportMutationOptions() {
	return mutationOptions({
		mutationFn: async () => {
			const { data, response } = await exportAccountData({
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			downloadFile(
				data,
				attachmentFilename(response, EXPORT_FALLBACK_FILENAME)
			);
		},
		meta: { failure: 'Failed to download your data' },
	});
}

export function organizationExportMutationOptions() {
	return mutationOptions({
		mutationFn: async () => {
			const { data, response } = await exportOrganizationData({
				parseAs: 'blob',
				fetch: downloadFetch,
			});
			downloadFile(
				data,
				attachmentFilename(response, EXPORT_FALLBACK_FILENAME)
			);
		},
		meta: { failure: 'Failed to download the organization data' },
	});
}
