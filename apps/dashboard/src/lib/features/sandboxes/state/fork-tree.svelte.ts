/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Sandbox } from '@snapflow/api-client';
import type { SandboxDetail } from './sandbox-detail.svelte.ts';

export class ForkTree {
	readonly #detail: SandboxDetail;
	readonly query = $derived.by(() => this.#detail.forksQuery);
	readonly ancestors: readonly Sandbox[] = $derived.by(
		() => this.#detail.forksQuery.data?.ancestors ?? []
	);
	readonly children: readonly Sandbox[] = $derived.by(
		() => this.#detail.forksQuery.data?.forks ?? []
	);

	constructor(detail: SandboxDetail) {
		this.#detail = detail;
	}
}
