<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const PENDING_LABEL = 'Sandbox';
const BACK_LABEL = 'Back to sandboxes';
</script>

<script lang="ts">
import type { Snippet } from 'svelte';
import SectionError from '#lib/components/app/section-error.svelte';
import QueryFeedbackState from '#lib/components/feedback/query-feedback-state.svelte';
import { useSidebarPane } from '#lib/components/page/sidebar-pane.svelte.ts';
import ResourceRowActions from '#lib/components/resource/resource-row-actions.svelte';
import ResourceWorkspace from '#lib/components/resource/resource-workspace.svelte';
import { provideModalContext } from '#lib/components/ui/modal/modal-stack.svelte.ts';
import SandboxConnectPopover from '#lib/features/sandboxes/components/sandbox-connect-popover.svelte';
import SandboxStateBadge from '#lib/features/sandboxes/components/sandbox-state-badge.svelte';
import {
	SandboxDetail,
	setSandboxDetail,
} from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import {
	SandboxDetailActions,
	setSandboxDetailActions,
} from '#lib/features/sandboxes/state/sandbox-detail-actions.svelte.ts';
import AppWindowTerminal from '~icons/keyline-icons/app-window-terminal-two-tone';

let { sandboxId, children }: { sandboxId: string; children: Snippet } =
	$props();

const detail = setSandboxDetail(new SandboxDetail(() => sandboxId));
const actions = setSandboxDetailActions(new SandboxDetailActions());

useSidebarPane(() =>
	detail.query.isLoadingError || detail.deleted
		? null
		: {
				label: actions.sandbox?.name ?? PENDING_LABEL,
				back: actions.back,
				groups: detail.paneGroups,
			}
);
provideModalContext();
</script>

{#if detail.deleted}
	<SectionError
		title="This sandbox was deleted, or you can't see it any more"
		backHref={actions.sandboxesHref}
		backLabel={BACK_LABEL}
	/>
{:else if detail.query.isError && !actions.sandbox}
	<SectionError
		title="Couldn't load this sandbox"
		details={detail.query.error?.message}
		backHref={actions.sandboxesHref}
		backLabel={BACK_LABEL}
		onRetry={detail.query.refetch}
	/>
{:else if !actions.sandbox}
	<ResourceWorkspace breadcrumbs={actions.parentCrumbs} title={PENDING_LABEL}>
		<QueryFeedbackState
			query={detail.query}
			errorMessage="Couldn't load this sandbox"
			loadingMessage="Loading the sandbox"
		/>
	</ResourceWorkspace>
{:else}
	{@const sandbox = actions.sandbox}
	<ResourceWorkspace
		breadcrumbs={[
			...actions.parentCrumbs,
			{ label: sandbox.name, tile: { icon: AppWindowTerminal } },
		]}
		title={sandbox.name}
		query={detail.query}
		actions={actions.headerActions}
	>
		{#snippet status()}
			<SandboxStateBadge variant="pill" {sandbox} />
		{/snippet}
		{#snippet trailing()}
			<SandboxConnectPopover sandboxId={sandbox.id} />
			<ResourceRowActions actions={actions.moreActions} label="More actions" />
		{/snippet}
		{@render children()}
	</ResourceWorkspace>
{/if}
