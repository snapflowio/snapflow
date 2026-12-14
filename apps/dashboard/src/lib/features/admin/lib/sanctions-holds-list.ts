/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import {
	adminSearchField,
	adminSortFields,
} from '#lib/features/admin/lib/admin-list.ts';

export const SANCTIONS_HOLD_SORT_OPTIONS = [
	{ id: 'organization', label: 'Organization' },
	{ id: 'amount', label: 'Amount' },
	{ id: 'held', label: 'Held' },
] as const;

export const SANCTIONS_HOLD_FILTER_KEYS = [] as const;

export const sanctionsHoldsSearchSchema = z.object({
	q: adminSearchField,
	...adminSortFields(['organization', 'amount', 'held']),
});
