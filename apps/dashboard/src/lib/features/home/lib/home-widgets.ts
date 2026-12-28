/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const WidgetWindow = {
	NOW: 'Now',
	THIS_MONTH: 'This month',
	LAST_7_DAYS: 'Last 7 days',
	LAST_30_DAYS: 'Last 30 days',
	LAST_6_MONTHS: 'Last 6 months',
} as const;

export type WidgetWindow = (typeof WidgetWindow)[keyof typeof WidgetWindow];

export const WidgetAccess = {
	BILLING: 'Needs access to billing',
	PAYOUTS: 'Needs access to payouts',
	MACHINES: 'Needs access to machines',
	SERVICES: 'Needs access to projects and services',
	DEPLOYMENTS: 'Needs access to deployments',
	SANDBOXES: 'Needs access to sandboxes',
} as const;

export type WidgetAccess = (typeof WidgetAccess)[keyof typeof WidgetAccess];

export interface WidgetQuery {
	readonly data: unknown;
	readonly isError: boolean;
	readonly isFetching: boolean;
	refetch: () => unknown;
}

export const TOP_SANDBOX_LIMIT = 5;
export const RECENT_DEPLOYMENT_ROWS = 5;
export const RUNNING_SANDBOX_ROWS = 5;
export const RUNNING_SANDBOX_LIMIT = 100;
export const MONTHLY_SPEND_MONTHS = 6;
export const EARNINGS_DAYS = 30;
export const WIDGET_SKELETON_ROWS = 4;

const ISO_MONTH_PREFIX_LENGTH = 'YYYY-MM'.length;
const FIRST_DAY_SUFFIX = '-01T00:00:00.000Z';

export function utcMonthStartIso(now: Date): string {
	return `${now.toISOString().slice(0, ISO_MONTH_PREFIX_LENGTH)}${FIRST_DAY_SUFFIX}`;
}
