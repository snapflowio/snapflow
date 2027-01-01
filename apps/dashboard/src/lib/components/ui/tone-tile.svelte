<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import type { Snippet } from 'svelte';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import { cn } from '#lib/utils/utils.ts';
import { NOTICE_TONE_STYLES, type NoticeTone } from './notice-tone.ts';

interface ToneTileProps {
	tone: NoticeTone;
	icon?: IconComponent;
	children?: Snippet;
}

let { tone, icon, children }: ToneTileProps = $props();

const style = $derived(NOTICE_TONE_STYLES[tone]);
const Icon = $derived(icon ?? style.icon);
</script>

<span
	aria-hidden="true"
	class={cn(
		'tone-tile flex size-7 shrink-0 items-center justify-center rounded-lg',
		style.toneClass
	)}
>
	{#if children}
		{@render children()}
	{:else}
		<Icon class="size-4" />
	{/if}
</span>
