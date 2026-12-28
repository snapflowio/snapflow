/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostPosting } from '@snapflow/api-client';
import { createInfiniteQuery } from '@tanstack/svelte-query';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { hostPostingsInfiniteQueryOptions } from '#lib/api/settlement/host-earnings.ts';

export class EarningsPostings {
	readonly query;
	readonly postings: HostPosting[] = $derived.by(() =>
		cursorPageItems(this.query.data)
	);
	openId = $state<string | null>(null);
	readonly openPosting: HostPosting | null = $derived(
		this.postings.find((posting) => posting.id === this.openId) ?? null
	);

	constructor(machineId: () => string | null) {
		this.query = createInfiniteQuery(() => ({
			...hostPostingsInfiniteQueryOptions(machineId() ?? undefined),
			...cursorPages,
		}));
	}

	open = (postingId: string): void => {
		this.openId = postingId;
	};

	close = (): void => {
		this.openId = null;
	};
}
