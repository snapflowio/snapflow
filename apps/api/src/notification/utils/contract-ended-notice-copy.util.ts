/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LEGAL_EMAIL_DATE_FORMAT } from '../../legal/constants/consumer-declaration.constants';
import { DASHBOARD_NOTICE_PATH } from '../constants/notice.constants';
import type { NoticeCopy } from '../types/notice.types';

export function contractEndedNoticeCopy(
	organizationName: string,
	deletedAfter: Date
): NoticeCopy {
	const deadline = LEGAL_EMAIL_DATE_FORMAT.format(deletedAfter);
	return {
		subject: `${organizationName} is stopped and will be deleted`,
		heading: `${organizationName} is stopped and will be deleted`,
		paragraphs: [
			`The only owner of ${organizationName} ended their Snapflow contract. All compute in ${organizationName} has been stopped.`,
			`After ${deadline}, ${organizationName} is deleted with its services, sandboxes, volumes, snapshots and backups.`,
			`To keep ${organizationName}, its owner can make another member an owner under Members before then. The organization is then no longer stopped or deleted, and its services can be started again.`,
		],
		note: `Otherwise export the data you need before ${deadline}.`,
		action: { label: 'Open members', path: DASHBOARD_NOTICE_PATH.MEMBERS },
	};
}

export function contractReinstatedNoticeCopy(
	teamName: string | null
): NoticeCopy {
	const action = {
		label: 'Open dashboard',
		path: DASHBOARD_NOTICE_PATH.HOME,
	};
	if (teamName === null) {
		return {
			subject: 'Your Snapflow contract continues',
			heading: 'Your Snapflow contract continues',
			paragraphs: [
				'Snapflow took back the end of your contract. Your account and its data are no longer going to be deleted.',
				'Sandboxes and services that were stopped when the contract ended stay stopped until you start them.',
			],
			note: 'Reply to this email if you still want the contract to end.',
			action,
		};
	}
	return {
		subject: `${teamName} is no longer going to be deleted`,
		heading: `${teamName} is no longer going to be deleted`,
		paragraphs: [
			`The Snapflow contract of the only owner of ${teamName} continues, so ${teamName} and its data are kept.`,
			'Its sandboxes and services stay stopped until a member starts them.',
		],
		note: 'Reply to this email if you think this is a mistake.',
		action,
	};
}
