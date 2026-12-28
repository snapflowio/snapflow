/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DASHBOARD_NOTICE_PATH } from '../constants/notice.constants';
import type { NoticeCopy } from '../types/notice.types';

export function logBudgetReachedNoticeCopy(
	organizationName: string,
	logName: string,
	limitGib: number
): NoticeCopy {
	return {
		subject: `${organizationName}: daily limit for ${logName} reached`,
		heading: `The daily limit for ${logName} is reached`,
		paragraphs: [
			`${organizationName} stored ${limitGib} GiB of compressed ${logName} today, so new lines are not stored until 00:00 UTC. Machines that stored less than their share of the limit keep storing theirs.`,
			'Your services keep running, and their logs can still be followed live.',
		],
		note: 'Lower the log level of the service that writes the most to stay below the limit.',
		action: { label: 'View projects', path: DASHBOARD_NOTICE_PATH.PROJECTS },
	};
}
