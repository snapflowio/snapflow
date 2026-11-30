<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import CircleAlert from '@lucide/svelte/icons/circle-alert';
import CircleCheck from '@lucide/svelte/icons/circle-check';
import Info from '@lucide/svelte/icons/info';
import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
import type { Snippet } from 'svelte';
import type { ClassValue } from 'svelte/elements';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { NoticeTone } from './notice-tone.ts';

export type { NoticeTone } from './notice-tone.ts';

export interface NoticeProps {
	action?: Snippet;
	announce?: boolean;
	description?: string | Snippet;
	info?: string | Snippet;
	infoHref?: string;
	title: string | Snippet;
	tone?: NoticeTone;
	class?: ClassValue;
}

const NOTICE_TONES = {
	info: {
		icon: Info,
		iconColor: 'text-(--text-primary)',
		surface: 'border-border bg-surface-1',
		text: 'text-(--text-primary)',
	},
	success: {
		icon: CircleCheck,
		iconColor: 'text-(--success)',
		surface: 'border-border bg-surface-1',
		text: 'text-(--text-primary)',
	},
	warning: {
		icon: TriangleAlert,
		iconColor: 'text-(--warning)',
		surface: 'border-warning-border bg-warning-surface',
		text: 'text-warning-text',
	},
	error: {
		icon: CircleAlert,
		iconColor: 'text-(--error)',
		surface: 'border-error-border bg-error-surface',
		text: 'text-error-text',
	},
} as const satisfies Record<
	NoticeTone,
	{ icon: IconComponent; iconColor: string; surface: string; text: string }
>;
</script>

<script lang="ts">
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import { cn } from '#lib/utils/utils.ts';
import { noticeRole, setNoticeTone } from './notice-tone.ts';

let {
	action,
	announce = true,
	description,
	info,
	infoHref,
	title,
	tone = 'info',
	class: className,
}: NoticeProps = $props();

const toneStyle = $derived(NOTICE_TONES[tone]);
setNoticeTone(() => tone);
</script>

<div
	role={announce ? noticeRole(tone) : undefined}
	class={cn(
		'flex min-h-11 flex-wrap items-center gap-x-2.5 gap-y-1 rounded-xl border py-1.5 pr-2 pl-3.5 text-sm leading-5',
		toneStyle.surface,
		toneStyle.text,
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
				<span class="ml-1.5">{description}</span>
			{:else if description}
				<span class="ml-1.5">{@render description()}</span>
			{/if}
		</p>
		{#if info}
			<InfoTooltip content={info} href={infoHref} />
		{/if}
	</div>
	{#if action}
		<div class="flex shrink-0 flex-wrap items-center gap-1">
			{@render action()}
		</div>
	{/if}
</div>
