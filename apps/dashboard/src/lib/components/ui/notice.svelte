<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { Snippet } from 'svelte';
import type { ClassValue } from 'svelte/elements';
import type { NoticeTone } from './notice-tone.ts';

export type { NoticeTone } from './notice-tone.ts';

export interface NoticeProps {
	action?: Snippet;
	announce?: boolean;
	description?: string | Snippet;
	info?: string | Snippet;
	title: string | Snippet;
	tone?: NoticeTone;
	class?: ClassValue;
}
</script>

<script lang="ts">
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import { cn } from '#lib/utils/utils.ts';
import {
	NOTICE_SURFACE_CLASS,
	NOTICE_TONE_STYLES,
	noticeRole,
	setNoticeTone,
} from './notice-tone.ts';

let {
	action,
	announce = true,
	description,
	info,
	title,
	tone = 'info',
	class: className,
}: NoticeProps = $props();

const toneStyle = $derived(NOTICE_TONE_STYLES[tone]);
setNoticeTone(() => tone);
</script>

<div
	role={announce ? noticeRole(tone) : undefined}
	class={cn(
		'flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border py-1.5 pr-2 pl-3.5 text-sm leading-5',
		NOTICE_SURFACE_CLASS,
		className
	)}
>
	<toneStyle.icon class={cn('size-4 shrink-0', toneStyle.iconColor)} />
	<div class="flex min-w-0 flex-1 basis-48 items-center gap-1.5 py-1">
		<p class="min-w-0 text-pretty">
			<span class="font-medium">
				{#if typeof title === 'string'}
					{title}
				{:else}
					{@render title()}
				{/if}
			</span>
			{#if typeof description === 'string'}
				<span class="ml-1.5 text-(--text-muted)">{description}</span>
			{:else if description}
				<span class="ml-1.5 text-(--text-muted)">{@render description()}</span>
			{/if}
		</p>
		{#if info}
			<InfoTooltip content={info} />
		{/if}
	</div>
	{#if action}
		<div class="flex shrink-0 flex-wrap items-center gap-1">
			{@render action()}
		</div>
	{/if}
</div>
