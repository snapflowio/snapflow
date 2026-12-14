/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Sandbox } from '@snapflow/api-client';
import { userErrorMessage } from '#lib/api/errors/api-error-details.ts';
import type { SandboxDetail } from './sandbox-detail.svelte.ts';

export class ForkTree {
	isOpen = $state(false);
	readonly #detail: SandboxDetail;
	readonly loading = $derived.by(() => this.#detail.forksQuery.isPending);
	readonly errorMessage: string | null = $derived.by(() =>
		this.#detail.forksQuery.isError
			? userErrorMessage(this.#detail.forksQuery.error)
			: null
	);
	readonly ancestors: readonly Sandbox[] = $derived.by(
		() => this.#detail.forksQuery.data?.ancestors ?? []
	);
	readonly children: readonly Sandbox[] = $derived.by(
		() => this.#detail.forksQuery.data?.forks ?? []
	);

	constructor(detail: SandboxDetail) {
		this.#detail = detail;
	}

	open = (): void => {
		this.isOpen = true;
	};

	close = (): void => {
		this.isOpen = false;
	};
}
