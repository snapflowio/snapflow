/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateProject,
	createProject,
	type DuplicateProject,
	deleteProject,
	duplicateProject,
	type ExportProject,
	exportProject,
	type ImportProject,
	importProject,
	listProjects,
	type ProjectSummary,
	previewProjectImport,
	type UpdateProject,
	updateProject,
} from '@snapflow/api-client';
import {
	getProjectOptions,
	getProjectQueryKey,
	getProjectStatisticsOptions,
	getProjectStatisticsQueryKey,
	listEnvironmentsQueryKey,
	listProjectsOptions,
	listProjectsQueryKey,
	listServicesQueryKey,
	listTagsQueryKey,
} from '@snapflow/api-client/svelte-query';
import {
	type MutationFunctionContext,
	mutationOptions,
	type QueryKey,
} from '@tanstack/svelte-query';
import { allPagesOptions } from '#lib/api/client/cursor-pagination.ts';
import { appMutationOptions } from '#lib/api/client/mutation-meta.ts';
import { operationQueryKey } from '#lib/api/client/operation-key.ts';
import { unlessTextConflict } from '#lib/api/errors/text-conflict.ts';

export const PROJECT_LIST_KEYS: readonly QueryKey[] = [
	listProjectsQueryKey(),
	getProjectStatisticsQueryKey(),
];

export const PROJECT_DETAIL_QUERY_KEY: QueryKey = operationQueryKey(
	getProjectQueryKey({ path: { projectId: '' } })
);

type ProjectReference = Pick<ProjectSummary, 'id'>;

export interface ProjectChange {
	project: ProjectReference;
	body: UpdateProject;
}

export interface ProjectEnvChange {
	project: ProjectReference;
	env: string;
	expectedEnv: string;
}

export interface ProjectDuplication {
	project: ProjectReference;
	body: DuplicateProject;
}

export interface ProjectExport {
	project: ProjectReference;
	body: ExportProject;
}

export function projectQueryKey(projectId: string): QueryKey {
	return getProjectQueryKey({ path: { projectId } });
}

export function projectStatisticsQueryOptions() {
	return getProjectStatisticsOptions();
}

function invalidateProject(
	{ id }: ProjectReference,
	context: MutationFunctionContext
): Promise<void> {
	return context.client.invalidateQueries({ queryKey: projectQueryKey(id) });
}

export function allProjectsQueryOptions() {
	return allPagesOptions(
		listProjectsQueryKey(),
		async (cursor, signal) =>
			(await listProjects({ query: { cursor }, signal })).data
	);
}

export function projectSearchQueryOptions(q: string, limit: number) {
	return listProjectsOptions({ query: { q, limit } });
}

export function projectQueryOptions(projectId: string) {
	return getProjectOptions({ path: { projectId } });
}

export function createProjectMutationOptions() {
	return mutationOptions({
		mutationFn: async (body: CreateProject) =>
			(await createProject({ body })).data,
		meta: {
			invalidates: [...PROJECT_LIST_KEYS, listTagsQueryKey()],
			success: 'Project created',
			failure: 'Failed to create project',
		},
	});
}

export function updateProjectMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ project, body }: ProjectChange) =>
			(await updateProject({ path: { projectId: project.id }, body })).data,
		onSuccess: (_project, { project }, _result, context) =>
			invalidateProject(project, context),
		meta: {
			invalidates: [...PROJECT_LIST_KEYS, listTagsQueryKey()],
			success: 'Project updated',
			failure: 'Failed to update project',
		},
	});
}

export function updateProjectEnvMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ project, env, expectedEnv }: ProjectEnvChange) =>
			(
				await updateProject({
					path: { projectId: project.id },
					body: { env, expectedEnv },
				})
			).data,
		onSuccess: (_project, { project }, _result, context) =>
			invalidateProject(project, context),
		meta: {
			success: 'Project environment variables saved',
			failure: unlessTextConflict(
				'Failed to save project environment variables'
			),
		},
	});
}

export function duplicateProjectMutationOptions() {
	return appMutationOptions({
		mutationFn: async ({ project, body }: ProjectDuplication) =>
			(await duplicateProject({ path: { projectId: project.id }, body })).data,
		onSuccess: ({ projectId }, _duplication, _result, context) =>
			Promise.all([
				invalidateProject({ id: projectId }, context),
				context.client.invalidateQueries({
					queryKey: listEnvironmentsQueryKey({ query: { projectId } }),
				}),
			]),
		meta: {
			invalidates: [
				...PROJECT_LIST_KEYS,
				listServicesQueryKey(),
				listTagsQueryKey(),
			],
			success: (_environment, { body }) =>
				body.targetEnvironmentId ? 'Services duplicated' : 'Project duplicated',
			failure: 'Failed to duplicate project',
		},
	});
}

export function exportProjectMutationOptions() {
	return mutationOptions({
		mutationFn: async ({ project, body }: ProjectExport) =>
			(await exportProject({ path: { projectId: project.id }, body })).data,
		meta: {
			success: 'Project exported',
			failure: 'Failed to export project',
		},
	});
}

export function previewProjectImportMutationOptions() {
	return mutationOptions({
		mutationFn: async (body: ImportProject) =>
			(await previewProjectImport({ body })).data,
	});
}

export function importProjectMutationOptions() {
	return appMutationOptions({
		mutationFn: async (body: ImportProject) =>
			(await importProject({ body })).data,
		meta: {
			invalidates: [
				...PROJECT_LIST_KEYS,
				listServicesQueryKey(),
				listTagsQueryKey(),
			],
			success: ({ projectName }) => `Imported ${projectName}`,
			failure: 'Failed to import project',
		},
	});
}

export function deleteProjectMutationOptions() {
	return appMutationOptions({
		mutationFn: async (project: ProjectSummary) => {
			await deleteProject({ path: { projectId: project.id } });
			return project;
		},
		meta: {
			invalidates: [...PROJECT_LIST_KEYS, listTagsQueryKey()],
			success: (project) => `Deleted ${project.name}`,
			failure: 'Failed to delete project',
		},
	});
}
