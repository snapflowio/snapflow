/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery, useQueryClient } from '@tanstack/svelte-query';
import type { WorkloadAccess } from '#lib/api/workloads/access.ts';
import { shouldRetryToolboxRequest } from '#lib/api/workloads/toolbox.ts';

const SESSION_REFRESH_LEAD_MILLISECONDS = 5_000;
const MINIMUM_SESSION_REFRESH_DELAY_MILLISECONDS = 30_000;
const WORKLOAD_SYSTEM_SESSION_QUERY_SCOPE = 'workload-system-session';

export interface WorkloadSystemSessionArgs {
	enabled: boolean;
	scope: readonly (string | null)[];
	open: () => Promise<WorkloadAccess>;
}

interface WorkloadSystemSessionData {
	lifetime: number;
	expiresAt: number;
	url: string;
}

function sessionStaleTime({ lifetime }: WorkloadSystemSessionData): number {
	return Math.max(lifetime - SESSION_REFRESH_LEAD_MILLISECONDS, 0);
}

function sessionRefreshDelay({
	expiresAt,
	lifetime,
}: WorkloadSystemSessionData): number {
	const remaining = Math.min(expiresAt - performance.now(), lifetime);
	return Math.max(
		remaining - SESSION_REFRESH_LEAD_MILLISECONDS,
		MINIMUM_SESSION_REFRESH_DELAY_MILLISECONDS
	);
}

async function openWorkloadSystemSession(
	open: () => Promise<WorkloadAccess>
): Promise<WorkloadSystemSessionData> {
	const access = await open();
	const lifetime = access.sessionLifetimeMilliseconds;
	return {
		lifetime,
		expiresAt: performance.now() + lifetime,
		url: access.url,
	};
}

export class WorkloadSystemSession {
	readonly query;
	readonly #queryClient = useQueryClient();
	readonly #queryKey;

	constructor(args: () => WorkloadSystemSessionArgs) {
		this.#queryKey = $derived([
			WORKLOAD_SYSTEM_SESSION_QUERY_SCOPE,
			...args().scope,
		] as const);
		this.query = createQuery(() => {
			const { enabled, open } = args();
			return {
				queryKey: this.#queryKey,
				queryFn: () => openWorkloadSystemSession(open),
				enabled,
				staleTime: ({ state }) =>
					state.data ? sessionStaleTime(state.data) : 0,
				retry: shouldRetryToolboxRequest,
				refetchInterval: ({ state }) =>
					state.data ? sessionRefreshDelay(state.data) : false,
				refetchIntervalInBackground: true,
			};
		});
	}

	refresh = (): Promise<void> =>
		this.#queryClient.invalidateQueries(
			{ queryKey: this.#queryKey },
			{ cancelRefetch: false }
		);

	ensureFresh = (): Promise<void> =>
		this.#queryClient.refetchQueries(
			{ queryKey: this.#queryKey, stale: true },
			{ cancelRefetch: false }
		);
}
