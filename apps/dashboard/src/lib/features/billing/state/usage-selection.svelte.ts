/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type BillingUsageSelection,
	billingUsageSearchSchema,
	billingUsageWindow,
	CALENDAR_MONTH_PERIOD,
	formatMonthKey,
	selectedMonth,
	shiftMonth,
} from '#lib/features/billing/lib/usage/billing-usage-period.ts';
import {
	USAGE_PERIOD,
	type UsagePeriod,
} from '#lib/features/billing/lib/usage/usage-period.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';

export class UsageSelection {
	readonly #params = new SearchParams(billingUsageSearchSchema);

	readonly current = $derived(this.#params.current);
	readonly range = $derived(billingUsageWindow(this.current));
	readonly calendarMonth = $derived(
		this.current.period === CALENDAR_MONTH_PERIOD
	);
	readonly #month = $derived(selectedMonth(this.current));
	readonly monthLabel = $derived(formatMonthKey(this.#month));
	readonly exportPeriod: UsagePeriod = $derived(
		this.current.period === CALENDAR_MONTH_PERIOD
			? USAGE_PERIOD.CUSTOM
			: this.current.period
	);
	readonly emptyMessage = $derived(
		this.calendarMonth ? 'No usage in this month' : 'No usage in this period'
	);

	select = (selection: Omit<BillingUsageSelection, 'month'>): void => {
		void this.#params.update(selection);
	};

	stepMonth = (offset: number): void => {
		void this.#params.update({
			period: CALENDAR_MONTH_PERIOD,
			month: shiftMonth(this.#month, offset),
			from: '',
			to: '',
		});
	};
}
