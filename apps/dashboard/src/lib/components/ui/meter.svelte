<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { ClassValue } from 'svelte/elements';
import { PERCENT_SCALE } from '#lib/utils/format.ts';

export type MeterVariant = 'default' | 'compact' | 'gauge';
export type MeterTone = 'auto' | 'default' | 'warning' | 'error';

export interface MeterProps {
	label: string;
	value: number;
	maximum: number;
	valueText: string;
	variant?: MeterVariant;
	tone?: MeterTone;
	class?: ClassValue;
}

export const QUOTA_WARNING_RATIO = 0.8;

const TRACK_CLASS: Record<MeterVariant, string> = {
	default: 'h-1.5 rounded-full bg-surface-7',
	compact: 'h-0.5 rounded-full bg-surface-7',
	gauge: 'h-1.5 rounded-full bg-surface-7',
};

const FILL_TONE_CLASS: Record<Exclude<MeterTone, 'auto'>, string> = {
	default: 'bg-(--accent)',
	warning: 'bg-(--warning)',
	error: 'bg-(--destructive)',
};

function percentOf(value: number, maximum: number): number {
	if (maximum <= 0) return 0;
	return Math.min(
		PERCENT_SCALE,
		Math.max(0, (value / maximum) * PERCENT_SCALE)
	);
}

function autoTone(value: number, maximum: number): Exclude<MeterTone, 'auto'> {
	if (maximum <= 0) return 'default';
	const ratio = value / maximum;
	if (ratio > 1) return 'error';
	if (ratio >= QUOTA_WARNING_RATIO) return 'warning';
	return 'default';
}
</script>

<script lang="ts">
import { Meter } from 'bits-ui';
import { prefersReducedMotion } from 'svelte/motion';
import { cn } from '#lib/utils/utils.ts';

let {
	label,
	value,
	maximum,
	valueText,
	variant = 'default',
	tone = 'auto',
	class: className,
}: MeterProps = $props();

const resolvedTone = $derived(
	tone === 'auto' ? autoTone(value, maximum) : tone
);
const fillPercent = $derived(percentOf(value, maximum));
</script>

<div class={cn('relative w-full', className)}>
	<Meter.Root
		value={Math.min(value, maximum)}
		max={maximum}
		aria-label={label}
		aria-valuetext={valueText}
		class={cn('relative w-full overflow-hidden', TRACK_CLASS[variant])}
	>
		<span
			class={cn(
				'relative block h-full',
				'rounded-full',
				FILL_TONE_CLASS[resolvedTone],
				!prefersReducedMotion.current &&
					'transition-[width] duration-(--motion-emphasis) ease-(--ease-enter)'
			)}
			style:width={`${fillPercent}%`}
		></span>
	</Meter.Root>
</div>
