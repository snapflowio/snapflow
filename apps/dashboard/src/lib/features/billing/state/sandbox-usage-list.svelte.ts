/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createInfiniteQuery, keepPreviousData } from '@tanstack/svelte-query';
import { sandboxUsageInfiniteQueryOptions } from '#lib/api/billing/usage.ts';
import {
	CURSOR_PAGE_SIZE,
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { HIGHEST_COST_FIRST } from '#lib/features/billing/lib/usage/billing-usage.ts';
import { USAGE_RECORD_PARAM } from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import type { UsageWindow } from '#lib/features/billing/lib/usage/usage-period.ts';
import { OpenRowParam } from '#lib/routing/open-row-param.svelte.ts';

export class SandboxUsageList {
	readonly query;
	readonly usage = $derived.by(() => cursorPageItems(this.query.data));
	readonly totalMicroUsd = $derived.by(
		() => this.query.data?.pages[0]?.totalMicroUsd ?? '0'
	);
	readonly panel = new OpenRowParam(
		() => this.usage,
		(row) => row.sandboxId,
		{ param: USAGE_RECORD_PARAM, closeWithBack: true }
	);

	constructor(range: () => UsageWindow) {
		this.query = createInfiniteQuery(() => ({
			...sandboxUsageInfiniteQueryOptions({
				limit: CURSOR_PAGE_SIZE,
				...HIGHEST_COST_FIRST,
				...range(),
			}),
			...cursorPages,
			placeholderData: keepPreviousData,
		}));
	}
}
