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
import type {
	HTMLAnchorAttributes,
	HTMLButtonAttributes,
} from 'svelte/elements';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';

interface SidebarActionProps
	extends Omit<HTMLButtonAttributes, 'aria-label' | 'class' | 'type'>,
		Pick<HTMLAnchorAttributes, 'href' | 'target' | 'rel'> {
	label: string;
	icon?: IconComponent;
	shortcut?: readonly string[];
	children?: Snippet;
}

const BUTTON_TYPE = 'button';
</script>

<script lang="ts">
import { mergeProps } from 'bits-ui';
import Tooltip from '#lib/components/ui/tooltip/tooltip.svelte';
import {
	SIDEBAR_ACTION_CLASS,
	SIDEBAR_ICON_CLASS,
} from '#lib/features/dashboard/lib/sidebar-constants.ts';
import { getSidebar } from '#lib/features/dashboard/state/sidebar.svelte.ts';

let {
	label,
	icon: Icon,
	shortcut,
	href,
	children,
	...rest
}: SidebarActionProps = $props();

const sidebar = getSidebar();
</script>

<Tooltip content={label} {shortcut} side={sidebar.tooltipSide}>
	{#snippet child({ props })}
		<svelte:element
			this={href ? 'a' : BUTTON_TYPE}
			{...mergeProps(rest, props)}
			{href}
			type={href ? undefined : BUTTON_TYPE}
			aria-label={label}
			class={SIDEBAR_ACTION_CLASS}
		>
			{#if Icon}
				<Icon aria-hidden="true" class={SIDEBAR_ICON_CLASS} />
			{/if}
			{@render children?.()}
		</svelte:element>
	{/snippet}
</Tooltip>
