/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const WidgetWindow = {
	THIS_MONTH: 'This month',
	LAST_30_DAYS: 'Last 30 days',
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

export const RECENT_DEPLOYMENT_ROWS = 4;
export const RUNNING_SANDBOX_ROWS = 4;
export const RUNNING_SANDBOX_LIMIT = 100;
export const EARNINGS_DAYS = 30;
export const WIDGET_SKELETON_ROWS = 4;
