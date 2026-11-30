<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { type NoticeRole, noticeRole } from '#lib/components/ui/notice-tone.ts';

export type PageBannerPlacement = 'page' | 'shell';

const LIVE_REGION_ROLES = [
	'status',
	'alert',
] as const satisfies readonly NoticeRole[];

const MESSAGE_SEPARATOR = '·';

interface PageBannerProps {
	placement?: PageBannerPlacement;
}
</script>

<script lang="ts">
import Chip from '#lib/components/ui/chip/chip.svelte';
import Notice from '#lib/components/ui/notice.svelte';
import PageBannerCountdown from './page-banner-countdown.svelte';
import { type PageBannerItem, pageBanner } from './page-banner-state.svelte.ts';

let { placement = 'page' }: PageBannerProps = $props();

const banner = $derived(pageBanner.current);

$effect(() => {
	if (placement !== 'page') return undefined;
	return pageBanner.claim();
});
</script>

{#snippet card(item: PageBannerItem)}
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
	{/snippet}
	<Notice
		tone={item.tone}
		title={item.message}
		description={item.countdown || item.description ? description : undefined}
		action={item.action ? action : undefined}
		announce={false}
	/>
{/snippet}

{#if placement === 'page'}
	{#if banner}
		<div class="shrink-0">{@render card(banner)}</div>
	{/if}
{:else}
	{#each LIVE_REGION_ROLES as role (role)}
		<div {role} aria-atomic="true" class="shrink-0">
			{#if banner && noticeRole(banner.tone) === role}
				{#if pageBanner.claimed}
					<span class="sr-only">
						{[banner.message, banner.description].filter(Boolean).join(' ')}
					</span>
				{:else}
					<div class="px-4 pt-4 md:px-8">
						{@render card(banner)}
					</div>
				{/if}
			{/if}
		</div>
	{/each}
{/if}
