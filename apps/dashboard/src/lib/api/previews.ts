/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	deletePreviewDeployment,
	type PreviewDeployment,
	redeployPreviewDeployment,
} from '@snapflow/api-client';
import {
	listPreviewDeploymentsOptions,
	listPreviewDeploymentsQueryKey,
} from '@snapflow/api-client/svelte-query';
import { mutationOptions, type QueryKey } from '@tanstack/svelte-query';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';

export const PREVIEW_LIST_KEYS: readonly QueryKey[] = [
	operationQueryKey(
		listPreviewDeploymentsQueryKey({ path: { serviceId: '' } })
	),
];

export function applicationPreviewsQueryOptions(serviceId: string) {
	return listPreviewDeploymentsOptions({ path: { serviceId } });
}

export function redeployPreviewMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ id }: PreviewDeployment) =>
			(await redeployPreviewDeployment({ path: { previewId: id } })).data,
		meta: {
			invalidates: PREVIEW_LIST_KEYS,
			success: 'Preview deployment queued',
			failure: 'Failed to redeploy the preview',
		},
	});
}

export function deletePreviewMutationOptions() {
	return mutationOptions({
		mutationFn: async (preview: PreviewDeployment) => {
			await deletePreviewDeployment({ path: { previewId: preview.id } });
			return preview;
		},
		meta: {
			invalidates: PREVIEW_LIST_KEYS,
			success: 'Preview deleted',
			failure: 'Failed to delete the preview',
		},
	});
}
