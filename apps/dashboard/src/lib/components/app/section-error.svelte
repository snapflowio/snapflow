<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const DEFAULT_TITLE = "This page couldn't load";
</script>

<script lang="ts">
import type { Snippet } from 'svelte';
import type { ClassValue } from 'svelte/elements';
import EmptyState, {
	type EmptyStateHeadingLevel,
} from '#lib/components/feedback/empty-state.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import CircleAlert from '~icons/keyline-icons/circle-alert-two-tone';
import ErrorDetails from './error-details.svelte';

interface SectionErrorProps {
	title?: string;
	level?: EmptyStateHeadingLevel;
	details?: string;
	backHref?: string;
	backLabel?: string;
	onRetry?: () => Promise<unknown>;
	actions?: Snippet;
	class?: ClassValue;
}

let {
	title = DEFAULT_TITLE,
	level,
	details,
	backHref,
	backLabel,
	onRetry,
	actions: extraActions,
	class: className,
}: SectionErrorProps = $props();

let retrying = $state(false);

async function retry(run: () => Promise<unknown>): Promise<void> {
	retrying = true;
	try {
		await run();
	} finally {
		retrying = false;
	}
}
</script>

<div class="flex h-full flex-1 flex-col items-center justify-center">
	<EmptyState
		role="alert"
		size="lg"
		bordered={false}
		fill={false}
		icon={CircleAlert}
		{title}
		{level}
		class={className}
	>
		{#snippet actions()}
			{#if backHref && backLabel}
				<Chip variant="secondary" href={backHref}>{backLabel}</Chip>
			{/if}
			{@render extraActions?.()}
			{#if onRetry}
				<Chip
					variant="secondary"
					loading={retrying}
					onclick={() => void retry(onRetry)}
				>
					Try again
				</Chip>
			{/if}
		{/snippet}
	</EmptyState>
	{#if details}
		<ErrorDetails class="mx-auto mb-12 w-full max-w-lg" {details} />
	{/if}
</div>
