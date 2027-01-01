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
import Chip from '#lib/components/ui/chip/chip.svelte';
import {
	canRunSandboxLifecycleAction,
	isSandboxBecomingReady,
	sandboxStateLabel,
} from '#lib/features/sandboxes/lib/sandbox-state.ts';
import { getSandboxDetail } from '#lib/features/sandboxes/state/sandbox-detail.svelte.ts';
import { getSandboxDetailActions } from '#lib/features/sandboxes/state/sandbox-detail-actions.svelte.ts';
import { recoverFocus } from '#lib/features/services/lib/recover-focus.ts';
import LoaderCircle from '~icons/keyline-icons/loader-circle-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';

const STARTING_LABEL = 'Starting';

let { message }: { message: string } = $props();

const detail = getSandboxDetail();
const actions = getSandboxDetailActions();
const becomingReady = $derived(isSandboxBecomingReady(detail.sandbox));
const starting = $derived(actions.starting || becomingReady);
const canStart = $derived(
	detail.canWrite && canRunSandboxLifecycleAction(detail.sandbox, 'start')
);
const progressLabel = $derived(
	becomingReady ? sandboxStateLabel(detail.sandbox.state) : STARTING_LABEL
);

watch(
	() => starting,
	() => void recoverFocus(),
	{ lazy: true }
);
</script>

{#if starting}
	<FeedbackState
		class="h-full"
		message={`${progressLabel}... This view opens once the sandbox is running.`}
	>
		{#snippet action()}
			<LoaderCircle
				class="size-5 text-(--text-icon) animate-spin motion-reduce:animate-none"
			/>
		{/snippet}
	</FeedbackState>
{:else}
	<FeedbackState class="h-full" {message}>
		{#snippet action()}
			{#if canStart}
				<Chip variant="secondary" leftIcon={Play} onclick={actions.start}>
					Start sandbox
				</Chip>
			{/if}
		{/snippet}
	</FeedbackState>
{/if}
