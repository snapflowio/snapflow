<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import { watch } from 'runed';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import PaneConnecting from '#lib/components/feedback/pane-connecting.svelte';
import ResourceOptionsBar from '#lib/components/resource/resource-options-bar.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import SandboxPageFrame from '#lib/features/sandboxes/components/sandbox-page-frame.svelte';
import SandboxStartPrompt from '#lib/features/sandboxes/components/sandbox-start-prompt.svelte';
import {
	DESKTOP_RELEASE_SHORTCUT,
	desktopViewerUrl,
	isDesktopRelease,
} from '#lib/features/sandboxes/lib/sandbox-desktop.ts';
import { SandboxPage } from '#lib/features/sandboxes/lib/sandbox-routes.ts';
import { SandboxDesktop } from '#lib/features/sandboxes/state/sandbox-desktop.svelte.ts';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import WorkloadPaneBox from '#lib/features/workloads/components/workload-pane-box.svelte';
import WorkloadPaneError from '#lib/features/workloads/components/workload-pane-error.svelte';
import Play from '~icons/keyline-icons/play-two-tone';
import SquareArrowUpRight from '~icons/keyline-icons/square-arrow-up-right-two-tone';

const desktop = new SandboxDesktop();
const { detail, toolbox, computerUse, session } = desktop;
const hintId = $props.id();
let viewer = $state<HTMLIFrameElement | null>(null);
let newTabButton = $state<HTMLButtonElement | HTMLAnchorElement | null>(null);

function releaseKeyboard(event: MessageEvent<unknown>): void {
	if (isDesktopRelease(event, viewer)) newTabButton?.focus();
}

watch(
	() => computerUse.active,
	() => void recoverFocus(),
	{ lazy: true }
);
</script>

<svelte:window onmessage={releaseKeyboard} />

{#snippet desktopTools()}
	<p id={hintId} class="mr-auto text-(--text-muted) text-xs">
		Press {DESKTOP_RELEASE_SHORTCUT} to leave the desktop.
	</p>
	<Chip
		bind:ref={newTabButton}
		onclick={() => void desktop.openDesktop()}
		leftIcon={SquareArrowUpRight}
	>
		Open in new tab
	</Chip>
{/snippet}

<SandboxPageFrame page={SandboxPage.Desktop}>
	<WorkloadPaneBox>
		{#if !detail.canWrite}
			<FeedbackState
				class="h-full"
				message="Sandbox write permission is required to access the desktop."
			/>
		{:else if !desktop.interactive}
			<SandboxStartPrompt message="Start this sandbox to access its desktop." />
		{:else if toolbox.isPending ||
			computerUse.isPending ||
			(computerUse.active && session.query.isPending)}
			<PaneConnecting />
		{:else if computerUse.unavailable}
			<FeedbackState
				class="h-full"
				message="This sandbox has no desktop. Choose Desktop when you create a sandbox to use one."
			/>
		{:else if !toolbox.client || computerUse.error}
			<WorkloadPaneError
				message={(toolbox.error ?? computerUse.error)?.message ??
					'The sandbox desktop status could not be loaded.'}
				onRetry={() => void desktop.retry()}
			/>
		{:else if !computerUse.active}
			<FeedbackState
				class="h-full"
				message="Start the graphical desktop to use this sandbox interactively."
			>
				{#snippet action()}
					<Chip variant="secondary" leftIcon={Play} onclick={computerUse.start}>
						Start desktop
					</Chip>
				{/snippet}
			</FeedbackState>
		{:else if !session.query.data}
			<WorkloadPaneError
				message={session.query.error?.message ??
					'The desktop connection could not be established.'}
				onRetry={() => void session.refresh()}
			/>
		{:else}
			<div class="flex h-full min-h-0 flex-col">
				<ResourceOptionsBar extras={desktopTools} extrasAlign="end" />
				<iframe
					bind:this={viewer}
					aria-describedby={hintId}
					title={`Desktop for ${detail.sandbox.name}`}
					src={desktopViewerUrl(session.query.data.url)}
					class="min-h-0 w-full flex-1 border-0 bg-bg"
					referrerpolicy="no-referrer"
				></iframe>
			</div>
		{/if}
	</WorkloadPaneBox>
</SandboxPageFrame>
