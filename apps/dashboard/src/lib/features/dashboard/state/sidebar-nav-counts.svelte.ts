/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { DashboardNavigationItemView } from '#lib/features/dashboard/state/dashboard-navigation.svelte.ts';
import {
	AttentionArea,
	type AttentionSummary,
} from '#lib/features/home/lib/attention-item.ts';
import { getAttention } from '#lib/features/home/state/attention.svelte.ts';
import { pluralize } from '#lib/utils/text.ts';

export type SidebarNavCountTone = 'default' | 'error';

export interface SidebarNavCount {
	value: number;
	tone: SidebarNavCountTone;
	label: string;
}

type CountedItemId = Extract<
	DashboardNavigationItemView['id'],
	'home' | 'billing' | 'earnings' | 'machines'
>;

interface CountSource {
	area?: AttentionArea;
	noun: readonly [singular: string, plural: string];
}

const COUNT_SOURCES = {
	home: { noun: ['item needs attention', 'items need attention'] },
	billing: {
		area: AttentionArea.Billing,
		noun: ['billing issue', 'billing issues'],
	},
	earnings: {
		area: AttentionArea.Payouts,
		noun: ['payout issue', 'payout issues'],
	},
	machines: {
		area: AttentionArea.Machines,
		noun: ['machine needs attention', 'machines need attention'],
	},
} as const satisfies Record<CountedItemId, CountSource>;

function isCountedItem(
	id: DashboardNavigationItemView['id']
): id is CountedItemId {
	return Object.hasOwn(COUNT_SOURCES, id);
}

function toCount(
	summary: AttentionSummary,
	source: CountSource
): SidebarNavCount | undefined {
	if (summary.count === 0) return undefined;
	const [singular, plural] = source.noun;
	return {
		value: summary.count,
		tone: summary.blocking ? 'error' : 'default',
		label: pluralize(summary.count, singular, plural),
	};
}

export class SidebarNavCounts {
	readonly #attention = getAttention();

	of = (id: DashboardNavigationItemView['id']): SidebarNavCount | undefined => {
		if (!isCountedItem(id)) return undefined;
		const source: CountSource = COUNT_SOURCES[id];
		return toCount(this.#attention.summary(source.area), source);
	};
}
