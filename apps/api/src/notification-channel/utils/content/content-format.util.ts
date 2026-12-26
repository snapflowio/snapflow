/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	NOTIFICATION_DATE_FORMAT,
	NOTIFICATION_DATE_TIME_FORMAT,
	NOTIFICATION_TIME_FORMAT,
	PERCENT_FRACTION_DIGITS,
} from '../../constants/notification-copy.constants';

export function formatDate(date: Date): string {
	return NOTIFICATION_DATE_FORMAT.format(date);
}

export function formatTime(date: Date): string {
	return NOTIFICATION_TIME_FORMAT.format(date);
}

export function formatDateTime(date: Date): string {
	return NOTIFICATION_DATE_TIME_FORMAT.format(date);
}

export function formatPercent(value: number): string {
	return `${value.toFixed(PERCENT_FRACTION_DIGITS)}%`;
}

export function truncateToBytes(text: string, limit: number): string {
	const { read } = new TextEncoder().encodeInto(text, new Uint8Array(limit));
	return text.slice(0, read);
}

export function truncate(text: string, limit: number, suffix = ''): string {
	return text.length > limit ? `${text.substring(0, limit)}${suffix}` : text;
}
