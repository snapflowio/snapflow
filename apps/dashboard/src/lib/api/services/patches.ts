/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateServicePatch,
	createServicePatch,
	deletePatch,
	type ServicePatch,
	ServicePatchType,
	type UpdateServicePatch,
	updatePatch,
} from '@snapflow/api-client';
import {
	listServicePatchesOptions,
	listServicePatchesQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
} from '@tanstack/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { serviceChangesQueryKey } from '#lib/api/services/services.ts';

export interface ServicePatchDraft {
	current: ServicePatch | null;
	body: CreateServicePatch;
}

export interface ServicePatchChange {
	patch: ServicePatch;
	body: UpdateServicePatch;
}

const SAVE_FAILURE = 'Failed to save the patch';

export function servicePatchesQueryOptions(serviceId: string) {
	return listServicePatchesOptions({ path: { serviceId } });
}

function refreshPatches(
	serviceId: string,
	{ client }: MutationFunctionContext
): Promise<unknown> {
	return Promise.all([
		client.invalidateQueries({
			queryKey: listServicePatchesQueryKey({ path: { serviceId } }),
		}),
		client.invalidateQueries({ queryKey: serviceChangesQueryKey(serviceId) }),
	]);
}

function savedMessage({ type }: ServicePatch): string {
	return type === ServicePatchType.Delete
		? 'File marked for deletion'
		: 'Patch saved';
}

function updatedMessage({ body }: ServicePatchChange): string {
	if (body.enabled === undefined) return 'Patch saved';
	return body.enabled ? 'Patch turned on' : 'Patch turned off';
}

async function sendDraft(
	serviceId: string,
	{ current, body }: ServicePatchDraft
): Promise<ServicePatch> {
	if (!current) {
		return (await createServicePatch({ path: { serviceId }, body })).data;
	}
	const { type, content } = body;
	return (
		await updatePatch({
			path: { patchId: current.id },
			body: { type, content, expectedContent: current.content ?? undefined },
		})
	).data;
}

export function saveServicePatchMutationOptions(serviceId: string) {
	return appMutationOptions({
		mutationFn: (draft: ServicePatchDraft) => sendDraft(serviceId, draft),
		onSuccess: (_patch, _draft, _result, context) =>
			refreshPatches(serviceId, context),
		meta: { success: savedMessage, failure: SAVE_FAILURE },
	});
}

export function updateServicePatchMutationOptions() {
	return appMutationOptions({
		mutationFn: async ({ patch, body }: ServicePatchChange) =>
			(await updatePatch({ path: { patchId: patch.id }, body })).data,
		onSuccess: ({ serviceId }, _change, _result, context) =>
			refreshPatches(serviceId, context),
		meta: {
			success: (_patch, change) => updatedMessage(change),
			failure: SAVE_FAILURE,
		},
	});
}

export function deleteServicePatchMutationOptions() {
	return mutationOptions({
		mutationFn: async (patch: ServicePatch) => {
			await deletePatch({ path: { patchId: patch.id } });
			return patch;
		},
		onSuccess: ({ serviceId }, _patch, _result, context) =>
			refreshPatches(serviceId, context),
		meta: {
			success: 'Patch deleted',
			failure: 'Failed to delete the patch',
		},
	});
}
