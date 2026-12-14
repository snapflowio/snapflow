<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { AttentionItem } from '#lib/features/home/lib/attention-item.ts';

const MESSAGE_SEPARATOR = '·';

interface AttentionNoticesProps {
	items: readonly AttentionItem[];
}
</script>

<script lang="ts">
import PageBannerCountdown from '#lib/components/page-banner/page-banner-countdown.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';

let { items }: AttentionNoticesProps = $props();
</script>

{#if items.length > 0}
	<div class="flex flex-col gap-2">
		{#each items as item (item.id)}
			{#snippet description()}
				{#if item.countdown}
					<PageBannerCountdown countdown={item.countdown} />
					{#if item.description}
						<span aria-hidden="true">{MESSAGE_SEPARATOR}</span>
					{/if}
				{/if}
				{item.description ?? ''}
			{/snippet}
			{#snippet action()}
				{#if item.action}
					<Chip variant="secondary" size="compact" href={item.action.href}>
						{item.action.label}
					</Chip>
				{/if}
			{/snippet}
			<Notice
				tone={item.tone}
				title={item.title}
				description={item.countdown || item.description
					? description
					: undefined}
				action={item.action ? action : undefined}
				announce={false}
			/>
		{/each}
	</div>
{/if}
