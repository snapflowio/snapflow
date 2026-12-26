/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ORGANIZATION_CONTEXT_SEARCH_PARAM } from '@snapflow/organization-access';
import type {
	NoticeAction,
	NoticeCopy,
	OrganizationNotice,
} from '../types/notice.types';

export const NOTICE_DATE_FORMAT = new Intl.DateTimeFormat('en-US', {
	year: 'numeric',
	month: 'long',
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
	timeZone: 'UTC',
	timeZoneName: 'short',
});

export function formatNoticeDate(iso: string): string {
	return NOTICE_DATE_FORMAT.format(new Date(iso));
}

export function noticeUrl(
	dashboardUrl: string,
	organizationId: string,
	action: NoticeAction
): string {
	const url = new URL(`${dashboardUrl}${action.path}`);
	for (const [name, value] of Object.entries(action.search ?? {})) {
		url.searchParams.set(name, value);
	}
	url.searchParams.set(ORGANIZATION_CONTEXT_SEARCH_PARAM, organizationId);
	return url.toString();
}

export function organizationNotice(
	organizationName: string,
	{ subject, heading, paragraphs, action }: NoticeCopy
): OrganizationNotice {
	return {
		organizationName,
		subject,
		headline: heading,
		detail: paragraphs[0] ?? heading,
		action,
	};
}
