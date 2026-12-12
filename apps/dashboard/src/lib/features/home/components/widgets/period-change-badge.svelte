<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import ArrowDownRight from '@lucide/svelte/icons/arrow-down-right';
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import ArrowUpRight from '@lucide/svelte/icons/arrow-up-right';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type {
	ChangeDirection,
	PeriodChange,
} from '#lib/features/home/lib/period-change.ts';

const DIRECTION_ICONS: Record<ChangeDirection, IconComponent> = {
	up: ArrowUpRight,
	down: ArrowDownRight,
	flat: ArrowRight,
};
</script>

<script lang="ts">
import { cn } from '#lib/utils/utils.ts';

interface PeriodChangeBadgeProps {
	change: PeriodChange;
	comparison: string;
	good?: ChangeDirection | null;
}

let { change, comparison, good = null }: PeriodChangeBadgeProps = $props();

const Icon = $derived(DIRECTION_ICONS[change.direction]);
const positive = $derived(
	good !== null && change.direction !== 'flat' && change.direction === good
);
</script>

<span
	class={cn(
		'inline-flex shrink-0 items-center gap-1 text-sm tabular-nums',
		positive ? 'text-(--text-success)' : 'text-(--text-muted)'
	)}
>
	<Icon aria-hidden="true" class="size-3.5" />
	<span>{change.label}</span>
	<span class="sr-only">{comparison}</span>
</span>
