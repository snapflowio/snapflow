<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ChipInputProps } from './chip-input.svelte';

interface ChipCopyInputProps
	extends Omit<
		ChipInputProps,
		'value' | 'readonly' | 'endAdornment' | 'type' | 'clearable'
	> {
	value: string;
	concealable?: boolean;
	copyLabel?: string;
}

const COPY_TEXT = 'Copy';
</script>

<script lang="ts">
import CopyCodeButton from '#lib/components/ui/clipboard/copy-code-button.svelte';
import { cn } from '#lib/utils/utils.ts';
import ChipInput from './chip-input.svelte';

let {
	value,
	concealable = false,
	copyLabel = COPY_TEXT,
	class: className,
	ref = $bindable(null),
	...props
}: ChipCopyInputProps = $props();
</script>

{#snippet endAdornment()}
	<div class="-mr-1.5 flex shrink-0">
		<CopyCodeButton code={value} label={copyLabel} />
	</div>
{/snippet}

<ChipInput
	bind:ref
	readonly
	{value}
	{concealable}
	{endAdornment}
	{...props}
	class={cn('[&_input]:text-ellipsis [&_input]:text-(--text-muted)', className)}
/>
