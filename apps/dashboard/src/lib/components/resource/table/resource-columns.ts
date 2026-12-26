/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ResourceColumnMeta } from './resource-table.ts';

const COLUMN_WIDTH_PX = {
	TIME: 144,
	STATUS: 168,
	BADGE: 120,
	MONEY: 128,
	COUNT: 128,
	TAG: 128,
	LABEL: 168,
} as const;

const COLUMN_GROW = {
	NAME: 2,
	WIDE: 2,
	DATA: 1,
} as const;

export const NAME_COLUMN = {
	grow: COLUMN_GROW.NAME,
} as const satisfies ResourceColumnMeta;
export const WIDE_COLUMN = {
	grow: COLUMN_GROW.WIDE,
} as const satisfies ResourceColumnMeta;
export const GROW_COLUMN = {
	grow: COLUMN_GROW.DATA,
} as const satisfies ResourceColumnMeta;
export const TIME_COLUMN = {
	width: COLUMN_WIDTH_PX.TIME,
} as const satisfies ResourceColumnMeta;
export const STATUS_COLUMN = {
	width: COLUMN_WIDTH_PX.STATUS,
} as const satisfies ResourceColumnMeta;
export const BADGE_COLUMN = {
	width: COLUMN_WIDTH_PX.BADGE,
} as const satisfies ResourceColumnMeta;
export const TAG_COLUMN = {
	width: COLUMN_WIDTH_PX.TAG,
} as const satisfies ResourceColumnMeta;
export const LABEL_COLUMN = {
	width: COLUMN_WIDTH_PX.LABEL,
} as const satisfies ResourceColumnMeta;
export const MONEY_COLUMN = {
	width: COLUMN_WIDTH_PX.MONEY,
	align: 'end',
} as const satisfies ResourceColumnMeta;
export const COUNT_COLUMN = {
	width: COLUMN_WIDTH_PX.COUNT,
	align: 'end',
} as const satisfies ResourceColumnMeta;
