/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { addDays } from '../../../common/utils/time.util';
import {
	FUNDING_POLICY,
	FundingNoticeKind,
} from '../../constants/funding.constants';
import type { FundingNotice } from '../../events/funding-notice.event';
import type { UnfundedDeletions } from '../../queries/unfunded-deletions.query';
import type { FundingState } from './funding-state.util';

interface DeletionReminder {
	key: string;
	notice: FundingNotice;
}

function dueReminderDays(
	deleteAt: string,
	now: Date,
	reminderDays: readonly number[]
): number | undefined {
	const deadline = new Date(deleteAt);
	if (now >= deadline) return undefined;
	return reminderDays.findLast((days) => now >= addDays(deadline, -days));
}

export function dueDeletionReminders(
	now: Date,
	{ disksReleaseAt, storedDataDeleteAt }: UnfundedDeletions,
	{
		owedMicroUsd,
		storageMicroUsdPerHour,
	}: Pick<FundingState, 'owedMicroUsd' | 'storageMicroUsdPerHour'>
): DeletionReminder[] {
	const reminders: DeletionReminder[] = [];
	if (
		disksReleaseAt &&
		dueReminderDays(disksReleaseAt, now, [
			FUNDING_POLICY.diskReleaseReminderDays,
		])
	) {
		reminders.push({
			key: FundingNoticeKind.DISK_RELEASE_SCHEDULED,
			notice: {
				kind: FundingNoticeKind.DISK_RELEASE_SCHEDULED,
				disksReleaseAt,
			},
		});
	}
	const storedDays =
		storedDataDeleteAt &&
		dueReminderDays(
			storedDataDeleteAt,
			now,
			FUNDING_POLICY.storedDataReminderDays
		);
	if (storedDataDeleteAt && storedDays) {
		reminders.push({
			key: `${FundingNoticeKind.STORED_DATA_DELETION_SCHEDULED}-${storedDays}`,
			notice: {
				kind: FundingNoticeKind.STORED_DATA_DELETION_SCHEDULED,
				storedDataDeleteAt,
				storageMicroUsdPerHour: storageMicroUsdPerHour.toString(),
				storageOwedMicroUsd: owedMicroUsd.toString(),
			},
		});
	}
	return reminders;
}
