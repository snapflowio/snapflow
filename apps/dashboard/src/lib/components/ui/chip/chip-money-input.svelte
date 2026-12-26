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
import {
	formatUsdcInput,
	MICRO_USD_DECIMALS,
	parseUsdcInput,
} from '#lib/utils/usd.ts';
import type { ChipInputProps } from './chip-input.svelte';

export interface ChipMoneyInputProps
	extends Omit<
		ChipInputProps,
		'value' | 'type' | 'inputmode' | 'startAdornment' | 'oninput'
	> {
	value?: bigint | null;
	invalid?: boolean;
	decimals?: number;
	unit?: string;
	onValueChange?: (value: bigint | null) => void;
	trailing?: Snippet;
}

const DEFAULT_UNIT = 'USDC';
</script>

<script lang="ts">
import ChipInput from './chip-input.svelte';
import ChipInputPrefix from './chip-input-prefix.svelte';
import ChipInputSuffix from './chip-input-suffix.svelte';

let {
	value = $bindable(null),
	invalid = $bindable(false),
	decimals = MICRO_USD_DECIMALS,
	unit = DEFAULT_UNIT,
	onValueChange,
	trailing,
	onblur,
	ref = $bindable(null),
	...rest
}: ChipMoneyInputProps = $props();

let text = $state('');
let lastValue: bigint | null | undefined;

$effect.pre(() => {
	if (value === lastValue) return;
	lastValue = value;
	invalid = false;
	if (parseUsdcInput(text, decimals) === value) return;
	text = value === null ? '' : formatUsdcInput(value, decimals);
});

function handleInput(next: string): void {
	text = next;
	const parsed = parseUsdcInput(next, decimals);
	lastValue = parsed;
	value = parsed;
	invalid = parsed === null && next.trim() !== '';
	onValueChange?.(parsed);
}
</script>

{#snippet prefix()}
	<ChipInputPrefix>$</ChipInputPrefix>
{/snippet}

{#snippet suffix()}
	<ChipInputSuffix>{unit}</ChipInputSuffix>
	{@render trailing?.()}
{/snippet}

<ChipInput
	bind:ref
	type="text"
	inputmode="decimal"
	autocomplete="off"
	value={text}
	startAdornment={prefix}
	endAdornment={suffix}
	oninput={(event) => handleInput(event.currentTarget.value)}
	onblur={(event) => {
		if (value !== null) text = formatUsdcInput(value, decimals);
		onblur?.(event);
	}}
	{...rest}
/>
