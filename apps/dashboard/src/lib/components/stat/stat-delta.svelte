<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import ArrowDownRight from '~icons/keyline-icons/arrow-down-right-two-tone';
import ArrowRight from '~icons/keyline-icons/arrow-right-two-tone';
import ArrowUpRight from '~icons/keyline-icons/arrow-up-right-two-tone';
import type { ChangeDirection, PeriodChange } from './period-change.ts';

const DIRECTION_ICONS: Record<ChangeDirection, IconComponent> = {
	up: ArrowUpRight,
	down: ArrowDownRight,
	flat: ArrowRight,
};
</script>

<script lang="ts">
import { cn } from '#lib/utils/utils.ts';

interface StatDeltaProps {
	change: PeriodChange;
	comparison: string;
	good?: ChangeDirection | null;
}

let { change, comparison, good = null }: StatDeltaProps = $props();

const Icon = $derived(DIRECTION_ICONS[change.direction]);
const positive = $derived(
	good !== null && change.direction !== 'flat' && change.direction === good
);
</script>

<span
	title={comparison}
	class={cn(
		'inline-flex shrink-0 items-center gap-0.5 self-center rounded-full py-0.5 ps-1 pe-1.5 font-medium text-xs tabular-nums',
		positive
			? 'bg-(--success)/12 text-(--text-success)'
			: 'bg-surface-active text-(--text-muted)'
	)}
>
	<Icon aria-hidden="true" class="size-3.5" />
	<span>{change.label}</span>
	<span class="sr-only">{comparison}</span>
</span>
