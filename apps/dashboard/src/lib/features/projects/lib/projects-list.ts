/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ProjectSummary } from '@snapflow/api-client';
import * as z from 'zod';
import {
	type ResourceListSortAccessors,
	type ResourceListSortOption,
	sortColumnSchema,
	sortDirectionSchema,
} from '#lib/components/resource/resource-list.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import { workloadsBlockingDeletion } from '#lib/features/environments/lib/workload-counts.ts';
import { searchParamArray } from '#lib/routing/search-params.ts';
import { matchesSearch } from '#lib/utils/text.ts';

export const PROJECT_SEARCH_PLACEHOLDER = 'Search projects';

const SORT_COLUMNS = ['name', 'created', 'services'] as const;
type ProjectSortColumn = (typeof SORT_COLUMNS)[number];

export const PROJECT_SORT_OPTIONS: readonly ResourceListSortOption<ProjectSortColumn>[] =
	[
		{ id: 'name', label: 'Name' },
		{ id: 'created', label: 'Created' },
		{ id: 'services', label: 'Services' },
	];

export const PROJECT_SORT_ACCESSORS: ResourceListSortAccessors<
	ProjectSummary,
	ProjectSortColumn
> = {
	name: (project) => project.name,
	created: (project) => project.createdAt,
	services: (project) => project.serviceCount,
};

export const projectsSearchSchema = z.object({
	search: z.string().catch(''),
	tag: searchParamArray(z.string()).catch([]),
	sort: sortColumnSchema(SORT_COLUMNS),
	dir: sortDirectionSchema,
	create: z.stringbool().optional().catch(undefined),
});

export function matchesProject(
	project: ProjectSummary,
	search: string,
	tagIds: readonly string[]
): boolean {
	return (
		matchesSearch(search, [project.name, project.description]) &&
		(tagIds.length === 0 || project.tags.some((tag) => tagIds.includes(tag.id)))
	);
}

export function deleteProjectCopy(project: ProjectSummary): ConfirmCopy {
	const blocking = workloadsBlockingDeletion(project);
	return {
		title: 'Delete project',
		text: blocking
			? [
					{
						text: `This project still has ${blocking}. Delete or move them first.`,
						error: true,
					},
				]
			: [
					'Are you sure you want to delete ',
					{ text: project.name, bold: true },
					'? This action cannot be undone.',
				],
		confirmLabel: 'Delete project',
	};
}
