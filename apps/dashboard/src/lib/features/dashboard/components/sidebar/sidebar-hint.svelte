<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { SidebarHint } from '#lib/components/page/sidebar-pane.svelte.ts';

const ERROR_VALUE_CLASS = 'text-(--text-error)';
const COUNT_BADGE_CLASS =
	'h-4.5 min-w-4.5 justify-center rounded-sm bg-surface-active px-1';
const COUNT_VALUE_CLASS = 'text-(--text-subtle)';
</script>

<script lang="ts">
import { SidebarHintTone } from '#lib/components/page/sidebar-pane.svelte.ts';
import StatusRing from '#lib/components/ui/status/status-ring.svelte';
import { SIDEBAR_COLLAPSED_FADE_CLASS } from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { cn } from '#lib/utils/utils.ts';

let { hint }: { hint: SidebarHint } = $props();
</script>

<span
	class={cn(
		'flex shrink-0 items-center text-xs tabular-nums leading-none',
		SIDEBAR_COLLAPSED_FADE_CLASS,
		hint.value !== undefined && COUNT_BADGE_CLASS,
		hint.tone === SidebarHintTone.Error ? ERROR_VALUE_CLASS : COUNT_VALUE_CLASS
	)}
>
	{#if hint.value !== undefined}
		<span aria-hidden="true">{hint.value}</span>
	{:else if hint.tone === SidebarHintTone.Active}
		<StatusRing shape="dashed" tone="warning" live />
	{:else}
		<StatusRing shape="cross" tone="error" />
	{/if}
	<span class="sr-only">{hint.label}</span>
</span>
