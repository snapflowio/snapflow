/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { HostOffset } from '@snapflow/api-client';
import { createInfiniteQuery } from '@tanstack/svelte-query';
import {
	cursorPageItems,
	cursorPages,
} from '#lib/api/client/cursor-pagination.ts';
import { hostOffsetsInfiniteQueryOptions } from '#lib/api/settlement/host-earnings.ts';

export class EarningsOffsets {
	readonly query = createInfiniteQuery(() => ({
		...hostOffsetsInfiniteQueryOptions(),
		...cursorPages,
	}));
	readonly offsets: HostOffset[] = $derived(cursorPageItems(this.query.data));
}
