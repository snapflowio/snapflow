/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const REFRESH_INTERVALS = [
	{ label: 'Manual', milliseconds: false, value: 'off' },
	{ label: 'Every 5 s', milliseconds: 5_000, value: '5000' },
	{ label: 'Every 10 s', milliseconds: 10_000, value: '10000' },
	{ label: 'Every 30 s', milliseconds: 30_000, value: '30000' },
	{ label: 'Every 1 min', milliseconds: 60_000, value: '60000' },
] as const;

export type ResourceRefreshInterval =
	(typeof REFRESH_INTERVALS)[number]['milliseconds'];
