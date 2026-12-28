<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const MENU_SEMANTICS_RESET = {
	'aria-labelledby': undefined,
	'aria-orientation': undefined,
} as const;
</script>

<script lang="ts">
import type { DropdownMenuContentProps } from 'bits-ui';
import DropdownMenuContent from './dropdown-menu-content.svelte';
import DropdownMenuSearchInput from './dropdown-menu-search-input.svelte';

interface DropdownMenuSearchContentProps
	extends Omit<DropdownMenuContentProps, 'child' | 'onOpenAutoFocus'> {
	label: string;
	search?: string;
	placeholder?: string;
}

let {
	label,
	search = $bindable(''),
	placeholder = label,
	children,
	ref = $bindable(null),
	...rest
}: DropdownMenuSearchContentProps = $props();
</script>

<DropdownMenuContent
	bind:ref
	{...rest}
	onOpenAutoFocus={(event) => event.preventDefault()}
>
	{#snippet child({ props, wrapperProps })}
		<div {...wrapperProps}>
			<div
				{...props}
				{...MENU_SEMANTICS_RESET}
				role="dialog"
				aria-label={label}
			>
				<DropdownMenuSearchInput
					{placeholder}
					aria-label={placeholder}
					bind:value={search}
				/>
				{@render children?.()}
			</div>
		</div>
	{/snippet}
</DropdownMenuContent>
