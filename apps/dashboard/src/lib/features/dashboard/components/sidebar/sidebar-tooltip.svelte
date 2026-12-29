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

interface SidebarTooltipProps {
	label: string;
	shortcut?: string | readonly string[];
	child: Snippet<[{ props: Record<string, unknown> }]>;
}
</script>

<script lang="ts">
import Tooltip from '#lib/components/ui/tooltip/tooltip.svelte';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';

let { label, shortcut, child }: SidebarTooltipProps = $props();

const sidebar = getSidebar();
</script>

<Tooltip
	content={label}
	{shortcut}
	side={sidebar.tooltipSide}
	disabled={!sidebar.collapsed}
	{child}
/>
