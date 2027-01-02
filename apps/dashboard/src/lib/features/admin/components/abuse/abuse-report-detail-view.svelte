<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ABUSE_ROUTE_ID = '/(app)/(dashboard)/admin/abuse';
const REPORT_LABEL = 'Abuse report';
const LIST_LABEL = 'Abuse reports';
</script>

<script lang="ts">
import type { AbuseReportDetail } from '@snapflow/api-client';
import { createQuery } from '@tanstack/svelte-query';
import { adminAbuseReportQueryOptions } from '#lib/api/admin/abuse-reports.ts';
import { isNotFoundError } from '#lib/api/errors/snapflow-error.ts';
import SectionError from '#lib/components/app/section-error.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import HeaderPendingBar from '#lib/components/page/header-pending-bar.svelte';
import { useSidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import ResourcePageFrame from '#lib/components/resource/resource-page-frame.svelte';
import type { ResourceRowAction } from '#lib/components/resource/resource-row-action.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceStateBadge from '#lib/components/resource/resource-state-badge.svelte';
import ResourceWorkspace from '#lib/components/resource/resource-workspace.svelte';
import {
	ABUSE_REPORT_PAGE_META,
	AbuseReportPage,
	abuseReportDetailSearchSchema,
	abuseReportPaneGroups,
} from '#lib/features/admin/lib/abuse-report-navigation.ts';
import { adminLoadErrorMessage } from '#lib/features/admin/lib/admin-load-error.ts';
import { ABUSE_REPORT_CATEGORY_LABEL } from '#lib/features/admin/lib/lists/abuse-reports-list.ts';
import { copyId } from '#lib/features/admin/lib/lists/admin-list.ts';
import { AbuseReportActions } from '#lib/features/admin/state/abuse-report-actions.svelte.ts';
import { Path } from '#lib/routing/paths.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import { afterNavigate } from '$app/navigation';
import { resolve } from '$app/paths';
import { page } from '$app/state';
import Copy from '~icons/keyline-icons/copy-two-tone';
import ShieldAlert from '~icons/keyline-icons/shield-alert-two-tone';
import AbuseReportCaseTab from './abuse-report-case-tab.svelte';
import AbuseReportEvidence from './abuse-report-evidence.svelte';
import AbuseReportHistory from './abuse-report-history.svelte';
import AbuseReportOverview from './abuse-report-overview.svelte';

interface AbuseReportDetailViewProps {
	reportId: string;
}

let { reportId }: AbuseReportDetailViewProps = $props();

const search = new SearchParams(abuseReportDetailSearchSchema);
const reportQuery = createQuery(() => adminAbuseReportQueryOptions(reportId));
const loaded = $derived(reportQuery.data);
const actions = new AbuseReportActions(() => reportId);
const meta = $derived(ABUSE_REPORT_PAGE_META[search.current.tab]);
let listHref = $state<string>(resolve(Path.ADMIN_ABUSE));

afterNavigate(({ from }) => {
	if (from?.route.id === ABUSE_ROUTE_ID) {
		listHref = `${from.url.pathname}${from.url.search}`;
	}
});

const listCrumb = $derived({ label: LIST_LABEL, href: listHref });

useSidebarPane(() =>
	reportQuery.isLoadingError
		? null
		: {
				label: loaded
					? ABUSE_REPORT_CATEGORY_LABEL[loaded.report.category]
					: REPORT_LABEL,
				back: listCrumb,
				groups: abuseReportPaneGroups(
					page.url.pathname,
					search.current.tab,
					loaded
				),
			}
);

function moreActions(detail: AbuseReportDetail): ResourceRowAction[] {
	return [
		...actions.ladderActions(detail),
		{
			icon: Copy,
			label: 'Copy report ID',
			onSelect: () => copyId(detail.report.id),
			separated: true,
		},
	];
}
</script>

<svelte:head>
	{#if !loaded}
		<title>{REPORT_LABEL} · Snapflow</title>
	{/if}
</svelte:head>

{#if loaded}
	{const category = $derived(
		ABUSE_REPORT_CATEGORY_LABEL[loaded.report.category]
	)}
	<ResourceWorkspace
		breadcrumbs={[listCrumb, { label: category, tile: { icon: ShieldAlert } }]}
		title={category}
		query={reportQuery}
		actions={actions.headerActions(loaded)}
	>
		{#snippet status()}
			<ResourceStateBadge variant="pill" state={loaded.report.status} />
		{/snippet}
		{#snippet trailing()}
			<ResourceRowActions
				label="Abuse report actions"
				actions={moreActions(loaded)}
			/>
		{/snippet}
		<ResourcePageFrame
			label={meta.label}
			description={meta.description}
			name={REPORT_LABEL}
		>
			{#if search.current.tab === AbuseReportPage.Case}
				<AbuseReportCaseTab abuseCase={loaded.abuseCase} />
			{:else if search.current.tab === AbuseReportPage.Evidence}
				<AbuseReportEvidence evidence={loaded.evidence} />
			{:else if search.current.tab === AbuseReportPage.History}
				<AbuseReportHistory actions={loaded.actions} />
			{:else}
				<AbuseReportOverview detail={loaded} />
			{/if}
		</ResourcePageFrame>
	</ResourceWorkspace>
	<HeaderPendingBar pending={reportQuery.isRefetching} />
{:else}
	<ResourceWorkspace breadcrumbs={[listCrumb]} title={REPORT_LABEL}>
		{#if isNotFoundError(reportQuery.error)}
			<SectionError
				title="Report not found"
				backHref={listHref}
				backLabel="Back to abuse"
			/>
		{:else}
			<QueryFeedbackState
				errorMessage={adminLoadErrorMessage(
					reportQuery.error,
					'this abuse report'
				)}
				loadingMessage="Loading abuse report"
				query={reportQuery}
			/>
		{/if}
	</ResourceWorkspace>
{/if}
