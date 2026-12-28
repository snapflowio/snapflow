/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { NoticeCopy } from '../../notification/types/notice.types';
import { NOTICE_DATE_FORMAT } from '../../notification/utils/notice-format.util';
import { SUPPORT_ACCESS_ACTIVITY_PATH } from '../constants/support-access.constants';
import { SupportAccessGrantKind } from '../enums/support-access-grant-kind.enum';

export interface SupportAccessNotice {
	organizationName: string;
	memberName: string;
	reason: string;
	kind: SupportAccessGrantKind;
	startedAt: Date;
}

const ACTIVITY_ACTION = {
	label: 'View activity',
	path: SUPPORT_ACCESS_ACTIVITY_PATH,
} as const;

export function supportAccessNoticeCopy({
	organizationName,
	memberName,
	reason,
	kind,
	startedAt,
}: SupportAccessNotice): NoticeCopy {
	const started = NOTICE_DATE_FORMAT.format(startedAt);
	if (kind === SupportAccessGrantKind.EMERGENCY) {
		return {
			subject: `${organizationName}: Snapflow staff used emergency access`,
			heading: 'Snapflow staff used emergency access',
			paragraphs: [
				`Snapflow staff signed in as ${memberName} in ${organizationName} on ${started}. A second Snapflow admin approved this emergency access.`,
				`Reason recorded: ${reason}`,
			],
			note: 'Snapflow uses emergency access only for abuse, legal or security incidents. The session is listed in the activity log of the organization.',
			action: ACTIVITY_ACTION,
		};
	}
	return {
		subject: `${organizationName}: Snapflow support signed in as ${memberName}`,
		heading: 'Snapflow support signed in',
		paragraphs: [
			`Snapflow support signed in as ${memberName} in ${organizationName} on ${started}, using the support access an owner granted.`,
			`Reason given for the access: ${reason}`,
		],
		note: 'An owner can revoke support access at any time in organization settings. The session is listed in the activity log of the organization.',
		action: ACTIVITY_ACTION,
	};
}
