/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createQuery } from '@tanstack/svelte-query';
import { sandboxLogsQueryOptions } from '#lib/api/logs.ts';
import { logLineText } from '#lib/features/workloads/lib/workload-log-text.ts';
import { WorkloadLogFilters } from '#lib/features/workloads/state/workload-log-filters.svelte.ts';

export class SandboxLogs {
	readonly filters = new WorkloadLogFilters();
	readonly query;
	readonly lines: readonly string[] = $derived.by(() =>
		(this.query.data?.lines ?? []).map((line) =>
			logLineText(line, this.filters.timestamps)
		)
	);

	constructor(sandboxId: () => string) {
		this.query = createQuery(() =>
			sandboxLogsQueryOptions(
				sandboxId(),
				this.filters.query,
				this.filters.following
			)
		);
	}
}
