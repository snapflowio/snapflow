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

export interface OrganizationSuspendedTerms {
	reason: string | undefined;
	until: Date | null;
}

export function organizationSuspendedNoticeCopy(
	organizationName: string,
	{ reason, until }: OrganizationSuspendedTerms
): NoticeCopy {
	const period = until ? ` until ${LEGAL_EMAIL_DATE_FORMAT.format(until)}` : '';
	return {
		subject: `${organizationName} is suspended`,
		heading: `${organizationName} is suspended`,
		paragraphs: [
			`Snapflow suspended ${organizationName}${period}.`,
			...(reason ? [`Reason: ${reason}`] : []),
			'Its sandboxes and services stop, and its members cannot use it until the suspension ends.',
		],
		note: 'Reply to this email if you think this is a mistake.',
		action: { label: 'Open billing', path: DASHBOARD_NOTICE_PATH.BILLING },
	};
}
