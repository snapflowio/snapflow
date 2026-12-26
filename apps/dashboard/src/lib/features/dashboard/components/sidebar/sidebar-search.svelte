<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const SEARCH_LABEL = 'Search';
</script>

<script lang="ts">
import Search from '@lucide/svelte/icons/search';
import { mergeProps } from 'bits-ui';
import Kbd from '#lib/components/ui/kbd.svelte';
import {
	SIDEBAR_COLLAPSED_FADE_CLASS,
	SIDEBAR_FIND_KEYSHORTCUTS,
	SIDEBAR_FIND_SHORTCUT,
	SIDEBAR_ITEM_CLASS,
	SIDEBAR_ITEM_ICON_CLASS,
	SIDEBAR_ITEM_IDLE_CLASS,
	SIDEBAR_ITEM_LABEL_CLASS,
	SIDEBAR_SEARCH_ROW_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getGlobalCommands } from '#lib/features/dashboard/state/global-commands.svelte.ts';
import { cn } from '#lib/utils/utils.ts';
import SidebarTooltip from './sidebar-tooltip.svelte';

const commands = getGlobalCommands();
</script>

<SidebarTooltip label={SEARCH_LABEL} shortcut={SIDEBAR_FIND_SHORTCUT}>
	{#snippet child({ props })}
		<button
			{...mergeProps(props, { onclick: commands.togglePalette })}
			type="button"
			aria-keyshortcuts={SIDEBAR_FIND_KEYSHORTCUTS}
			class={cn(
				SIDEBAR_ITEM_CLASS,
				SIDEBAR_ITEM_IDLE_CLASS,
				SIDEBAR_SEARCH_ROW_CLASS
			)}
		>
			<Search aria-hidden="true" class={SIDEBAR_ITEM_ICON_CLASS} />
			<span class={SIDEBAR_ITEM_LABEL_CLASS}>{SEARCH_LABEL}</span>
			<Kbd
				keys={SIDEBAR_FIND_SHORTCUT}
				class={cn('shrink-0', SIDEBAR_COLLAPSED_FADE_CLASS)}
			/>
		</button>
	{/snippet}
</SidebarTooltip>
