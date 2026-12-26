/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const PAGE_TYPES = [
	'quickstart',
	'guide',
	'concept',
	'reference',
	'troubleshooting',
	'host-setup',
] as const;

export const AUDIENCES = ['customer', 'host', 'both'] as const;

export const PAGE_STATUSES = ['stub', 'written', 'verified'] as const;

export type PageType = (typeof PAGE_TYPES)[number];
export type Audience = (typeof AUDIENCES)[number];
export type PageStatus = (typeof PAGE_STATUSES)[number];
