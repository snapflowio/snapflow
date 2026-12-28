/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DeploymentListItem } from '@snapflow/api-client';
import { DEPLOYMENTS_RETAINED_PER_OWNER } from '@snapflow/schemas/deployment/constants/deployment.constants';
import { LOG_TAIL } from '@snapflow/schemas/log/constants/log.constants';
import type { LogRecordLine } from '@snapflow/schemas/log/utils/log-lines.util';
import { sinceCutoff } from '@snapflow/schemas/log/utils/log-since.util';
import { createQuery } from '@tanstack/svelte-query';
import { watch } from 'runed';
import * as z from 'zod';
import { latestServiceDeploymentsQueryOptions } from '#lib/api/deployments.ts';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import {
	followServiceLogs,
	serviceContainersQueryOptions,
	serviceLogsQueryOptions,
} from '#lib/api/services/runtime.ts';
import {
	containerNames,
	serviceContainerSearchSchema,
} from '#lib/features/services/lib/containers/service-container.ts';
import { mergeLogLines } from '#lib/features/services/lib/monitoring/service-log-lines.ts';
import { logLineText } from '#lib/features/workloads/lib/workload-log-text.ts';
import { WorkloadLogFilters } from '#lib/features/workloads/state/workload-log-filters.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';

const FOLLOW_RETRY_MILLISECONDS = 10_000;

const serviceLogsSearchSchema = serviceContainerSearchSchema.extend({
	version: z.uuid().optional().catch(undefined),
});

interface ServiceLogsArgs {
	serviceId: string;
	running: boolean;
	canReadDeployments: boolean;
}

export class ServiceLogs {
	readonly #params = new SearchParams(serviceLogsSearchSchema);
	readonly container = $derived(this.#params.current.container);
	readonly version = $derived(this.#params.current.version);
	readonly filters = new WorkloadLogFilters();
	#live = $state.raw<readonly LogRecordLine[]>([]);
	followError = $state<string | null>(null);

	readonly query;
	readonly containersQuery;
	readonly deploymentsQuery;
	readonly containers: readonly string[] = $derived.by(() =>
		containerNames(this.containersQuery.data?.containers ?? [])
	);
	readonly versions: readonly DeploymentListItem[] = $derived.by(
		() =>
			this.deploymentsQuery.data?.items.filter(
				({ startedAt }) => startedAt !== null
			) ?? []
	);
	readonly #cutoff = $derived.by(() =>
		sinceCutoff(this.filters.since, new Date(this.query.dataUpdatedAt))
	);
	readonly lines: readonly string[] = $derived.by(() =>
		mergeLogLines(this.query.data?.lines ?? [], this.#live, {
			container: this.container,
			search: this.filters.appliedSearch,
			since: this.#cutoff,
		}).map((line) => logLineText(line, this.filters.timestamps))
	);

	constructor(args: () => ServiceLogsArgs) {
		this.query = createQuery(() =>
			serviceLogsQueryOptions(
				args().serviceId,
				{
					...this.filters.query,
					container: this.container,
					deploymentId: this.version,
				},
				this.filters.following
			)
		);
		this.containersQuery = createQuery(() =>
			serviceContainersQueryOptions(args().serviceId)
		);
		this.deploymentsQuery = createQuery(() => ({
			...latestServiceDeploymentsQueryOptions(
				args().serviceId,
				DEPLOYMENTS_RETAINED_PER_OWNER
			),
			enabled: args().canReadDeployments,
		}));
		const serviceId = $derived(args().serviceId);
		const streaming = $derived(
			this.filters.following && args().running && this.version === undefined
		);

		watch([() => serviceId, () => this.version], () => {
			this.#live = [];
		});
		$effect(() => {
			if (!streaming) return;
			const abort = new AbortController();
			void this.#follow(serviceId, abort.signal);
			return () => {
				abort.abort();
				this.followError = null;
			};
		});
	}

	selectContainer = (container: string): void => {
		void this.#params.update({ container: container || undefined });
	};

	selectVersion = (deploymentId: string): void => {
		void this.#params.update({ version: deploymentId || undefined });
	};

	async #follow(serviceId: string, signal: AbortSignal): Promise<void> {
		while (!signal.aborted) {
			let received: readonly LogRecordLine[] = [];
			try {
				for await (const { finished, unfinished } of followServiceLogs(
					serviceId,
					signal,
					() => {
						this.followError = null;
					}
				)) {
					received = [...received, ...finished].slice(-LOG_TAIL.MAXIMUM);
					this.#live = [...received, ...unfinished];
				}
			} catch (error) {
				if (!signal.aborted) this.followError = userErrorMessage(error);
			}
			if (signal.aborted) return;
			const wake = AbortSignal.any([
				signal,
				AbortSignal.timeout(FOLLOW_RETRY_MILLISECONDS),
			]);
			await new Promise((resolve) => {
				wake.addEventListener('abort', resolve, { once: true });
			});
			if (!signal.aborted) void this.query.refetch();
		}
	}
}
