/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { RecurringBackup } from '#lib/api/backups.ts';
import { pluralize } from '#lib/utils/text.ts';

const LIMIT_SEPARATOR = ' · ';

export const DATABASE_VOLUME_RESTORE_WARNING =
	'The backup brings back the users and passwords it was saved with. If the password changed since then, Snapflow and your services can no longer sign in.';

export function replaceExistingDescription(
	operation: 'restore' | 'import'
): string {
	return `Deletes everything in the database before the ${operation}. With MySQL, MariaDB and MongoDB the old data is gone even when the ${operation} fails. Without this option, the ${operation} stops when the database isn't empty.`;
}

export function retentionLabel({
	keepLatestCount,
	maximumAgeDays,
	maximumTotalSizeGiB,
}: RecurringBackup): string {
	const limits = [
		keepLatestCount && `Newest ${pluralize(keepLatestCount, 'file')}`,
		maximumAgeDays && pluralize(maximumAgeDays, 'day'),
		maximumTotalSizeGiB && `${maximumTotalSizeGiB} GiB`,
	].filter(Boolean);
	return limits.join(LIMIT_SEPARATOR) || 'Every file';
}

export function missingAlertLabel({
	missingAlertDays,
}: RecurringBackup): string {
	return missingAlertDays
		? `After ${pluralize(missingAlertDays, 'day')}`
		: 'Off';
}
