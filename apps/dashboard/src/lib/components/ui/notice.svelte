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
	NOTICE_TONE_STYLES,
	noticeRole,
	setNoticeTone,
} from './notice-tone.ts';
import ToneTile from './tone-tile.svelte';

let {
	action,
	announce = true,
	description,
	info,
	title,
	tone = 'info',
	class: className,
}: NoticeProps = $props();

setNoticeTone(() => tone);
</script>

<div
	role={announce ? noticeRole(tone) : undefined}
	class={cn(
		'tone-surface flex shrink-0 items-start gap-3 py-2 pr-2.5 pl-3 text-sm leading-5',
		NOTICE_TONE_STYLES[tone].toneClass,
		className
	)}
>
	<ToneTile {tone} />
	<div class="flex min-w-0 flex-1 flex-wrap items-center gap-x-4 gap-y-2">
		<div class="flex min-w-0 flex-1 basis-48 flex-col gap-0.5 py-1">
			<div class="flex min-w-0 items-center gap-1.5">
				<p class="min-w-0 text-pretty font-medium text-(--text-primary)">
					{#if typeof title === 'string'}
						{title}
					{:else}
						{@render title()}
					{/if}
				</p>
				{#if info}
					<InfoTooltip content={info} />
				{/if}
			</div>
			{#if typeof description === 'string'}
				<p class="text-pretty text-(--text-secondary)">{description}</p>
			{:else if description}
				<div class="text-pretty text-(--text-secondary)">
					{@render description()}
				</div>
			{/if}
		</div>
		{#if action}
			<div class="flex shrink-0 flex-wrap items-center gap-1.5 max-sm:pb-1">
				{@render action()}
			</div>
		{/if}
	</div>
</div>
