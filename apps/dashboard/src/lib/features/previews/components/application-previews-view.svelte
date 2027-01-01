<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import EmptyState from '#lib/components/feedback/empty-state.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import { getApplicationDetail } from '#lib/features/applications/state/application-detail.svelte.ts';
import {
	PreviewView,
	previewsSearchSchema,
	pullRequestTerms,
	receivesPullRequestsByWebhook,
	supportsPreviews,
} from '#lib/features/previews/lib/preview.ts';
import { PreviewsList } from '#lib/features/previews/state/previews-list.svelte.ts';
import ServicePageFrame, {
	type ServicePageSubview,
} from '#lib/features/services/components/service-page-frame.svelte';
import ServiceRecordContent from '#lib/features/services/components/service-record-content.svelte';
import {
	ServicePage,
	servicePageHref,
} from '#lib/features/services/lib/navigation/service-routes.ts';
import { getServiceDetail } from '#lib/features/services/state/service-detail.svelte.ts';
import { SearchParams } from '#lib/routing/search-params.svelte.ts';
import GitPullRequest from '~icons/keyline-icons/git-pull-request-two-tone';
import SettingsIcon from '~icons/keyline-icons/settings-two-tone';
import PreviewPanel from './preview-panel.svelte';
import PreviewSettingsView from './preview-settings-view.svelte';
import PreviewsTable from './previews-table.svelte';

const service = getServiceDetail();
const detail = getApplicationDetail();
const list = new PreviewsList(service);
const search = new SearchParams(previewsSearchSchema);
const supported = $derived(
	detail.query.data !== undefined && supportsPreviews(detail.query.data)
);
const listHref = $derived(
	servicePageHref(service.service, service.projectId, ServicePage.Previews)
);
const settingsHref = $derived(
	`${listHref}?${new URLSearchParams({ view: PreviewView.Settings })}`
);
const settings = $derived<ServicePageSubview | null>(
	supported && search.current.view === PreviewView.Settings
		? {
				label: 'Preview settings',
				description: 'Who gets a preview, its address and its variables.',
				backHref: listHref,
			}
		: null
);
const sourceHref = $derived(
	servicePageHref(service.service, service.projectId, ServicePage.General)
);
const autoDeployHref = $derived(
	servicePageHref(service.service, service.projectId, ServicePage.AutoDeploy)
);
</script>

{#snippet sourceAction()}
	<Chip variant="secondary" size="compact" href={sourceHref}>
		Open source settings
	</Chip>
{/snippet}

{#snippet webhookAction()}
	<Chip variant="secondary" size="compact" href={autoDeployHref}>
		Open deploy webhook
	</Chip>
{/snippet}

{#snippet pageActions()}
	<Chip
		variant="secondary"
		size="compact"
		leftIcon={SettingsIcon}
		href={settingsHref}
	>
		Settings
	</Chip>
{/snippet}

<ServicePageFrame
	page={ServicePage.Previews}
	subview={settings}
	actions={supported && !settings ? pageActions : undefined}
>
	<ServiceRecordContent {detail}>
		{#snippet children(application)}
			{#if settings}
				<PreviewSettingsView {application} />
			{:else}
				{#if !supported}
					<EmptyState
						icon={GitPullRequest}
						title="Previews need a connected repository"
						description="Deploy this application from a GitHub, GitLab, Gitea or Bitbucket provider to get a preview of each pull request. Other sources have no previews."
						size="sm"
						actions={service.canWrite ? sourceAction : undefined}
					/>
				{:else if application.isPreviewDeploymentsActive &&
					receivesPullRequestsByWebhook(application) &&
					list.previews.length === 0}
					<Notice
						tone="info"
						title={`Send ${pullRequestTerms(application).one} events to the deploy webhook.`}
						description={`Add the deploy webhook URL of this application to the repository with ${pullRequestTerms(application).one} events, next to push events. Previews start with the next ${pullRequestTerms(application).one} event.`}
						action={service.canWrite ? webhookAction : undefined}
					/>
				{:else if application.isPreviewDeploymentsActive &&
					list.previews.length >= application.previewLimit}
					<Notice
						tone="warning"
						title="The preview limit is reached."
						description="New pull requests get no preview. Delete a preview or raise the limit, then push to the pull request again."
					/>
				{/if}
				{#if supported || list.previews.length > 0}
					<PreviewsTable
						{application}
						{list}
						setupHref={service.canWrite ? settingsHref : undefined}
					/>
				{/if}
			{/if}
		{/snippet}
	</ServiceRecordContent>
	<PreviewPanel {list} runHref={service.deploymentHref} />
</ServicePageFrame>
