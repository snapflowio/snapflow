/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import type { ResourceSegment } from '#lib/components/resource/resource-options.ts';

export const EarningsView = {
	Postings: 'postings',
	Reductions: 'reductions',
	Offsets: 'offsets',
	Withdrawals: 'withdrawals',
} as const;

export type EarningsView = (typeof EarningsView)[keyof typeof EarningsView];

export const EARNINGS_SEGMENTS: readonly ResourceSegment<EarningsView>[] = [
	{ value: EarningsView.Postings, label: 'Postings' },
	{ value: EarningsView.Reductions, label: 'Reductions' },
	{ value: EarningsView.Offsets, label: 'Carried over' },
	{ value: EarningsView.Withdrawals, label: 'Withdrawals' },
];

export const earningsSearchSchema = z.object({
	view: z.enum(EarningsView).catch(EarningsView.Postings),
	machine: z.uuid().nullable().catch(null),
});

export function isEarningsView(value: string): value is EarningsView {
	return Object.values<string>(EarningsView).includes(value);
}
