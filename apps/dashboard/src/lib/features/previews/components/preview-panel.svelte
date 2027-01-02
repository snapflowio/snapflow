<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DETAIL_COLUMNS = 3;

import type { PreviewsList } from '#lib/features/previews/state/previews-list.svelte.ts';

interface PreviewPanelProps {
	list: PreviewsList;
	runHref: (deploymentId: string) => string;
}
</script>

<script lang="ts">
import { DeploymentStatus } from '@snapflow/api-client';
import PanelSection from '#lib/components/detail/panel-section.svelte';
import ResourceDetailsPanel from '#lib/components/resource/resource-details-panel.svelte';
import Stat from '#lib/components/stat/stat.svelte';
import StatGroup from '#lib/components/stat/stat-group.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import CopyableText from '#lib/components/ui/clipboard/copyable-text.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import Timestamp from '#lib/components/ui/timestamp.svelte';
import RunRows from '#lib/features/deployments/components/run-rows.svelte';
import { shortCommit } from '#lib/features/git-sources/lib/git-source.ts';
import { latestPreviewDeployment } from '#lib/features/previews/lib/preview.ts';
import SquareArrowOutUpRight from '~icons/keyline-icons/square-arrow-out-up-right-two-tone';
import PreviewHostLink from './preview-host-link.svelte';
import PreviewStatusBadge from './preview-status-badge.svelte';
import PullRequestLink from './pull-request-link.svelte';

let { list, runHref }: PreviewPanelProps = $props();

const preview = $derived(list.panel.lastRow);
const latest = $derived(preview && latestPreviewDeployment(preview));
</script>

{#snippet actions()}
	{#if preview?.url}
		<Chip
			variant="secondary"
			size="compact"
			aria-label="Open preview"
			rightIcon={SquareArrowOutUpRight}
			href={preview.url}
			target="_blank"
			rel="noopener noreferrer"
		>
			Open
		</Chip>
	{/if}
{/snippet}

<ResourceDetailsPanel
	open={list.panel.row !== null}
	title={preview?.pullRequestTitle ?? 'Preview'}
	resourceId={preview?.id}
	resourceIdLabel="Copy preview ID"
	width="wide"
	onClose={list.panel.close}
	onPrevious={list.panel.previous}
	onNext={list.panel.next}
	{actions}
>
	{#if preview}
		<div class="@container flex flex-col gap-4 pb-4">
			<StatGroup
				variant="plain"
				columns={DETAIL_COLUMNS}
				label="Preview details"
			>
				<Stat size="sm" label="Status">
					<PreviewStatusBadge {preview} />
				</Stat>
				<Stat size="sm" label="Pull request">
					<PullRequestLink {preview} />
				</Stat>
				<Stat size="sm" label="Author" value={preview.pullRequestAuthor} />
				<Stat size="sm" label="Branch" value={preview.branch} />
				<Stat size="sm" label="Commit">
					<CopyableText
						value={preview.commit}
						display={shortCommit(preview.commit)}
						label="Copy commit"
					/>
				</Stat>
				<Stat size="sm" label="Created">
					<Timestamp value={preview.createdAt} />
				</Stat>
			</StatGroup>
			<StatGroup variant="plain" columns={1} label="Preview host">
				<Stat size="sm" label="Host">
					<PreviewHostLink url={preview.url} />
				</Stat>
			</StatGroup>
			{#if latest?.status === DeploymentStatus.Error && latest.errorMessage}
				<Notice
					tone="error"
					title="The last deployment failed"
					description={latest.errorMessage}
				/>
			{/if}
		</div>
		<PanelSection title="Deployments">
			<RunRows
				runs={preview.deployments}
				{runHref}
				runLabel={({ title }) => title}
				emptyMessage="No deployments yet."
			/>
		</PanelSection>
	{/if}
</ResourceDetailsPanel>
