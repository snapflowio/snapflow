<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts">
import {
	SIDEBAR_FIND_KEYSHORTCUTS,
	SIDEBAR_FIND_SHORTCUT,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getGlobalCommands } from '#lib/features/dashboard/state/global-commands.svelte.ts';
import Search from '~icons/keyline-icons/search-two-tone';
import SidebarAction from './sidebar-action.svelte';

const commands = getGlobalCommands();
</script>

<SidebarAction
	label="Search"
	icon={Search}
	shortcut={SIDEBAR_FIND_SHORTCUT}
	aria-keyshortcuts={SIDEBAR_FIND_KEYSHORTCUTS}
	onclick={commands.togglePalette}
/>
