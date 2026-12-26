/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import {
	allDatabaseBackupsQueryOptions,
	allVolumeArchivesQueryOptions,
	type ListedBackup,
} from '#lib/api/backups.ts';
import {
	passesFilter,
	quickFilterTags,
	uniqueOptions,
} from '#lib/components/resource/filter/quick-filter.ts';
import type { ResourceQuickFilterField } from '#lib/components/resource/filter/resource-filter-panel.svelte';
import type { ResourceFilterTag } from '#lib/components/resource/resource-options.ts';
import { DEPLOYMENT_STATUS_OPTIONS } from '#lib/features/deployments/lib/deployment-status.ts';
import {
	BACKUP_KIND_OPTIONS,
	backupKindsSchema,
	backupSource,
	backupsOverviewSchema,
	backupTitle,
	runStatusesSchema,
} from '#lib/features/overview/lib/overview-lists.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { matchesSearch } from '#lib/utils/text.ts';

export class BackupsOverview {
	readonly #params = new SearchParams(backupsOverviewSchema);
	readonly search = this.#params.text('search');
	readonly #databases = createQuery(() => allDatabaseBackupsQueryOptions());
	readonly #volumes = createQuery(() => allVolumeArchivesQueryOptions());
	readonly #all: readonly ListedBackup[] = $derived(
		[...(this.#databases.data ?? []), ...(this.#volumes.data ?? [])].toSorted(
			(left, right) =>
				left.service.name.localeCompare(right.service.name) ||
				backupTitle(left).localeCompare(backupTitle(right))
		)
	);

	readonly isPending = $derived(
		this.#databases.isPending || this.#volumes.isPending
	);
	readonly isFetching = $derived(
		this.#databases.isFetching || this.#volumes.isFetching
	);
	readonly isError = $derived(this.#databases.isError || this.#volumes.isError);
	readonly fields: readonly ResourceQuickFilterField[] = $derived([
		{
			id: 'project',
			label: 'Project',
			options: uniqueOptions(
				this.#all.map(({ service }) => ({
					value: service.projectId,
					label: service.projectName,
				}))
			),
			values: this.#params.current.project,
			onChange: (project) => void this.#params.update({ project }),
		},
		{
			id: 'kind',
			label: 'Type',
			options: BACKUP_KIND_OPTIONS,
			values: this.#params.current.kind,
			onChange: (kind) =>
				void this.#params.update({ kind: backupKindsSchema.parse(kind) }),
		},
		{
			id: 'run',
			label: 'Last run',
			options: DEPLOYMENT_STATUS_OPTIONS,
			values: this.#params.current.run,
			onChange: (run) =>
				void this.#params.update({ run: runStatusesSchema.parse(run) }),
		},
	]);
	readonly filterTags: ResourceFilterTag[] = $derived(
		quickFilterTags(this.fields)
	);
	readonly shown: readonly ListedBackup[] = $derived.by(() => {
		const { project, kind, run } = this.#params.current;
		const search = this.search.value.trim();
		return this.#all.filter(
			(backup) =>
				passesFilter(project, backup.service.projectId) &&
				passesFilter(kind, backup.kind) &&
				(run.length === 0 ||
					(backup.lastRun !== null && run.includes(backup.lastRun.status))) &&
				matchesSearch(search, [
					backupTitle(backup),
					backupSource(backup),
					backup.service.name,
					backup.service.projectName,
					backup.destinationName,
				])
		);
	});

	refetch = (): void => {
		void this.#databases.refetch();
		void this.#volumes.refetch();
	};

	clearSearchAndFilters = (): void => {
		this.search.value = '';
		void this.#params.update({ search: '', project: [], kind: [], run: [] });
	};
}
