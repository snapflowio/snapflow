/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	bookmarkTemplate,
	type DeployTemplate,
	deployTemplate,
	type ListTemplatesData,
	type Template,
	type TemplateSummary,
	unbookmarkTemplate,
} from '@snapflow/api-client';
import {
	getTemplateOptions,
	getTemplateQueryKey,
	listTemplatesOptions,
	listTemplatesQueryKey,
	listTemplateTagsOptions,
} from '@snapflow/api-client/svelte-query';
import {
	keepPreviousData,
	type QueryClient,
	type QueryKey,
	queryOptions,
} from '@tanstack/svelte-query';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { SERVICE_LIST_KEYS } from '#lib/api/services/services.ts';

export type TemplateListQuery = NonNullable<ListTemplatesData['query']>;

export interface TemplateBookmarkChange {
	templateId: string;
	bookmarked: boolean;
}

export interface TemplateDeployment {
	templateId: string;
	body: DeployTemplate;
}

interface TemplateBookmarkSnapshot {
	lists: [QueryKey, TemplateSummary[] | undefined][];
	detail: Template | undefined;
}

const TEMPLATE_LISTS_QUERY_KEY = listTemplatesQueryKey();

export function templatesQueryOptions(query: TemplateListQuery = {}) {
	return queryOptions({
		...listTemplatesOptions({ query }),
		placeholderData: keepPreviousData,
	});
}

export function templateTagsQueryOptions() {
	return listTemplateTagsOptions();
}

export function templateQueryOptions(templateId: string) {
	return getTemplateOptions({ path: { templateId } });
}

function templateDetailKey(templateId: string) {
	return getTemplateQueryKey({ path: { templateId } });
}

async function markBookmarked(
	client: QueryClient,
	{ templateId, bookmarked }: TemplateBookmarkChange
): Promise<TemplateBookmarkSnapshot> {
	const detailKey = templateDetailKey(templateId);
	await Promise.all([
		client.cancelQueries({ queryKey: TEMPLATE_LISTS_QUERY_KEY }),
		client.cancelQueries({ queryKey: detailKey }),
	]);
	const snapshot: TemplateBookmarkSnapshot = {
		lists: client.getQueriesData<TemplateSummary[]>({
			queryKey: TEMPLATE_LISTS_QUERY_KEY,
		}),
		detail: client.getQueryData<Template>(detailKey),
	};
	client.setQueriesData<TemplateSummary[]>(
		{ queryKey: TEMPLATE_LISTS_QUERY_KEY },
		(templates) =>
			templates?.map((template) =>
				template.id === templateId ? { ...template, bookmarked } : template
			)
	);
	client.setQueryData<Template>(detailKey, (template) =>
		template ? { ...template, bookmarked } : template
	);
	return snapshot;
}

export function bookmarkTemplateMutationOptions() {
	return appMutationOptions({
		mutationFn: async ({ templateId, bookmarked }: TemplateBookmarkChange) => {
			const options = { path: { templateId } };
			await (bookmarked
				? bookmarkTemplate(options)
				: unbookmarkTemplate(options));
		},
		onMutate: (change, { client }) => markBookmarked(client, change),
		onError: (_error, { templateId }, snapshot, { client }) => {
			if (!snapshot) return;
			for (const [queryKey, templates] of snapshot.lists) {
				client.setQueryData(queryKey, templates);
			}
			client.setQueryData(templateDetailKey(templateId), snapshot.detail);
		},
		onSettled: (_data, _error, _change, _snapshot, { client }) =>
			client.invalidateQueries({ queryKey: TEMPLATE_LISTS_QUERY_KEY }),
		meta: {
			failure: (_error, { bookmarked }) =>
				bookmarked
					? 'Failed to bookmark the template'
					: 'Failed to remove the bookmark',
		},
	});
}

export function deployTemplateMutationOptions() {
	return appMutationOptions({
		mutationFn: async ({ templateId, body }: TemplateDeployment) =>
			(await deployTemplate({ path: { templateId }, body })).data,
		meta: {
			invalidates: SERVICE_LIST_KEYS,
			success: 'Service created',
			failure: 'Failed to create the service',
		},
	});
}
