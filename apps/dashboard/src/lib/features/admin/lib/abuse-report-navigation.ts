/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AbuseReportDetail } from '@snapflow/api-client';
import * as z from 'zod';
import {
	type SidebarHint,
	SidebarHintTone,
	type SidebarPaneGroup,
} from '#lib/components/page/sidebar-pane.svelte.ts';
import {
	type ResourceNavigationGroup,
	type ResourcePageMeta,
	resourcePaneGroups,
} from '#lib/components/resource/resource-navigation.ts';
import { pluralize } from '#lib/utils/text.ts';
import FileZip from '~icons/keyline-icons/file-zip-two-tone';
import History from '~icons/keyline-icons/history-two-tone';
import LayoutDashboard from '~icons/keyline-icons/layout-dashboard-two-tone';
import ShieldAlert from '~icons/keyline-icons/shield-alert-two-tone';

export const AbuseReportPage = {
	Overview: 'overview',
	Case: 'case',
	Evidence: 'evidence',
	History: 'history',
} as const;

export type AbuseReportPage =
	(typeof AbuseReportPage)[keyof typeof AbuseReportPage];

export const abuseReportDetailSearchSchema = z.object({
	tab: z.enum(AbuseReportPage).catch(AbuseReportPage.Overview),
});

export const ABUSE_REPORT_PAGE_META: Readonly<
	Record<AbuseReportPage, ResourcePageMeta>
> = {
	[AbuseReportPage.Overview]: {
		label: 'Overview',
		description: 'What was reported, by whom and when it is due.',
		icon: LayoutDashboard,
	},
	[AbuseReportPage.Case]: {
		label: 'Case',
		description: 'The abuse case this report belongs to.',
		icon: ShieldAlert,
	},
	[AbuseReportPage.Evidence]: {
		label: 'Evidence',
		description: 'Preserved with the case and deleted when its retention ends.',
		icon: FileZip,
	},
	[AbuseReportPage.History]: {
		label: 'History',
		description: 'Actions taken on this report.',
		icon: History,
	},
};

const ABUSE_REPORT_NAVIGATION: readonly ResourceNavigationGroup<AbuseReportPage>[] =
	[{ id: 'report', label: null, pages: Object.values(AbuseReportPage) }];

function countHint(value: number, noun: string): SidebarHint | undefined {
	if (value === 0) return undefined;
	return {
		tone: SidebarHintTone.Count,
		value,
		label: pluralize(value, noun),
	};
}

function pageHint(
	page: AbuseReportPage,
	detail: AbuseReportDetail
): SidebarHint | undefined {
	switch (page) {
		case AbuseReportPage.Evidence:
			return countHint(detail.evidence.length, 'item');
		case AbuseReportPage.History:
			return countHint(detail.actions.length, 'action');
		default:
			return undefined;
	}
}

export function abuseReportPaneGroups(
	pathname: string,
	active: AbuseReportPage,
	detail: AbuseReportDetail | undefined
): SidebarPaneGroup[] {
	return resourcePaneGroups({
		navigation: ABUSE_REPORT_NAVIGATION,
		meta: ABUSE_REPORT_PAGE_META,
		isActive: (page) => page === active,
		href: (page) =>
			page === AbuseReportPage.Overview ? pathname : `${pathname}?tab=${page}`,
		hint: (page) => (detail ? pageHint(page, detail) : undefined),
	});
}
