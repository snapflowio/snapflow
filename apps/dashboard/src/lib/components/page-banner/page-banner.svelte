<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { NoticeRole } from '#lib/components/ui/notice-tone.ts';

const LIVE_REGION_ROLES = [
	'status',
	'alert',
] as const satisfies readonly NoticeRole[];

const MESSAGE_SEPARATOR = '·';

const MORE_LINK_CLASS =
	'shrink-0 rounded-md text-(--text-muted) text-xs tabular-nums outline-none transition-colors duration-(--motion-quick) hover-hover:text-(--text-primary) focus-visible:focus-ring';
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import { NOTICE_TONE_STYLES } from '#lib/components/ui/notice-tone.ts';
import { Path, resolvePath } from '#lib/routing/paths.ts';
import { cn } from '#lib/utils/utils.ts';
import PageBannerCountdown from './page-banner-countdown.svelte';
import { type PageBannerItem, pageBanner } from './page-banner-state.svelte.ts';

const banner = $derived(pageBanner.current);
const role = $derived<NoticeRole>(banner?.urgent ? 'alert' : 'status');
</script>

{#snippet strip(item: PageBannerItem)}
	{const toneStyle = $derived(NOTICE_TONE_STYLES[item.tone])}
	<div
		class="flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 border-(--border-subtle) border-b px-4 py-1.5 text-sm leading-5 md:px-6"
	>
		<toneStyle.icon class={cn('size-4 shrink-0', toneStyle.iconColor)} />
		<p class="min-w-0 flex-1 basis-48 text-pretty">
			<span class="font-medium text-(--text-primary)">{item.message}</span>
			{#if item.countdown || item.description}
				<span class="ml-1.5 text-(--text-muted)">
					{#if item.countdown}
						<PageBannerCountdown countdown={item.countdown} />
						{#if item.description}
							<span aria-hidden="true">{MESSAGE_SEPARATOR}</span>
						{/if}
					{/if}
					{item.description ?? ''}
				</span>
			{/if}
		</p>
		{#if pageBanner.moreCount > 0}
			<a href={resolvePath(Path.HOME)} class={MORE_LINK_CLASS}>
				+{pageBanner.moreCount}
				more
				<span class="sr-only">notices</span>
			</a>
		{/if}
		{#if item.action && 'href' in item.action}
			<Chip variant="secondary" size="compact" href={item.action.href}>
				{item.action.label}
			</Chip>
		{:else if item.action}
			<Chip
				variant="secondary"
				size="compact"
				disabled={item.action.disabled}
				loading={item.action.loading}
				onclick={item.action.onSelect}
			>
				{item.action.label}
			</Chip>
		{/if}
	</div>
{/snippet}

{#each LIVE_REGION_ROLES as liveRole (liveRole)}
	<div role={liveRole} aria-atomic="true" class="shrink-0">
		{#if banner && role === liveRole}
			{@render strip(banner)}
		{/if}
	</div>
{/each}
