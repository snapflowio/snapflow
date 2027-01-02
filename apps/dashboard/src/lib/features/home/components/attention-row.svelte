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

interface AttentionRowProps {
	item: AttentionItem;
}
</script>

<script lang="ts">
import PageBannerCountdown from '#lib/components/page-banner/page-banner-countdown.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import ToneTile from '#lib/components/ui/tone-tile.svelte';
import { AttentionSeverity } from '#lib/features/home/lib/attention-item.ts';

let { item }: AttentionRowProps = $props();
</script>

<li class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 px-5 py-3">
	<ToneTile tone={item.tone} />
	<div class="flex min-w-0 flex-1 basis-56 flex-col gap-0.5">
		<p class="font-medium text-(--text-primary) text-sm">{item.title}</p>
		{#if item.countdown || item.description}
			<p class="text-pretty text-(--text-muted) text-sm">
				{#if item.countdown}
					<PageBannerCountdown countdown={item.countdown} />
					{#if item.description}
						<span aria-hidden="true">{MESSAGE_SEPARATOR}</span>
					{/if}
				{/if}
				{item.description ?? ''}
			</p>
		{/if}
	</div>
	{#if item.action}
		<Chip
			variant={item.severity === AttentionSeverity.Blocking
				? 'primary'
				: 'secondary'}
			size="compact"
			href={item.action.href}
		>
			{item.action.label}
		</Chip>
	{/if}
</li>
