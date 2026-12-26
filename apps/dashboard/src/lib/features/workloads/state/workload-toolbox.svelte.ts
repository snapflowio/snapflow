/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	createToolboxClient,
	type ToolboxClient,
} from '#lib/api/workloads/toolbox.ts';
import {
	WorkloadSystemSession,
	type WorkloadSystemSessionArgs,
} from './workload-system-session.svelte.ts';

export interface WorkloadToolboxArgs extends WorkloadSystemSessionArgs {
	workloadId: string;
	container?: string | null;
}

export class WorkloadToolbox {
	readonly client: ToolboxClient | null;
	readonly #session: WorkloadSystemSession;

	constructor(args: () => WorkloadToolboxArgs) {
		this.#session = new WorkloadSystemSession(args);
		const workloadId = $derived(args().workloadId);
		const container = $derived(args().container ?? null);
		const origin = $derived(
			this.#session.query.data
				? new URL(this.#session.query.data.url).origin
				: null
		);
		this.client = $derived(
			origin === null
				? null
				: {
						client: createToolboxClient(origin, this.refresh, container),
						scope: JSON.stringify([workloadId, container]),
						renewAccess: this.refresh,
						ensureAccess: this.#session.ensureFresh,
					}
		);
	}

	get isPending(): boolean {
		return this.#session.query.isPending;
	}

	get error(): Error | null {
		return this.#session.query.error;
	}

	refresh = (): Promise<void> => this.#session.refresh();
}
