<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
export interface ChartCursor {
	label: string;
	count: number;
	valueText: (index: number) => string;
}
</script>

<script lang="ts">
import type { ECharts } from 'echarts/core';
import { useResizeObserver } from 'runed';
import type { ClassValue } from 'svelte/elements';
import { SnapflowError } from '#lib/api/errors/snapflow-error.ts';
import FeedbackState from '#lib/components/feedback/feedback-state.svelte';
import type { ChartOption } from './echarts.ts';

interface EChartProps {
	option: ChartOption;
	cursor: ChartCursor;
	onHoverIndex?: (dataIndex: number | null) => void;
	class?: ClassValue;
}

const SHOW_TOOLTIP_ACTION = 'showTip';
const HIDE_TOOLTIP_ACTION = 'hideTip';
const CURSOR_KEYS: Partial<
	Record<string, (index: number, last: number) => number>
> = {
	ArrowLeft: (index) => index - 1,
	ArrowDown: (index) => index - 1,
	ArrowRight: (index) => index + 1,
	ArrowUp: (index) => index + 1,
	Home: () => 0,
	End: (_, last) => last,
};
const HOVER_EVENT = 'mouseover';
const LEAVE_EVENT = 'globalout';

let { option, cursor, onHoverIndex, class: className }: EChartProps = $props();
let loadError = $state<SnapflowError>();
let chart = $state.raw<ECharts>();
let cursorIndex = $state<number | null>(null);
const lastIndex = $derived(Math.max(cursor.count - 1, 0));
const readIndex = $derived(Math.min(cursorIndex ?? lastIndex, lastIndex));

function moveCursor(index: number): void {
	cursorIndex = Math.min(Math.max(index, 0), lastIndex);
	onHoverIndex?.(cursorIndex);
	chart?.dispatchAction({
		type: SHOW_TOOLTIP_ACTION,
		seriesIndex: 0,
		dataIndex: cursorIndex,
	});
}

function leaveCursor(): void {
	cursorIndex = null;
	onHoverIndex?.(null);
	chart?.dispatchAction({ type: HIDE_TOOLTIP_ACTION });
}

function handleKeydown(event: KeyboardEvent): void {
	const target = CURSOR_KEYS[event.key]?.(readIndex, lastIndex);
	if (target === undefined) return;
	event.preventDefault();
	moveCursor(target);
}

function mountChart(node: HTMLDivElement) {
	let cancelled = false;
	let introApplied = false;

	useResizeObserver(
		() => (chart ? node : null),
		() => {
			const instance = chart;
			const { clientWidth, clientHeight } = node;
			if (!instance || clientWidth === 0 || clientHeight === 0) return;
			if (
				clientWidth === instance.getWidth() &&
				clientHeight === instance.getHeight()
			) {
				return;
			}
			instance.resize();
		}
	);

	import('./echarts.ts')
		.then(({ initChart }) => {
			if (cancelled) return;
			const instance = initChart(node);
			instance.on(HOVER_EVENT, (params) => {
				onHoverIndex?.(
					typeof params.dataIndex === 'number' ? params.dataIndex : null
				);
			});
			instance.on(LEAVE_EVENT, () => onHoverIndex?.(null));
			chart = instance;
		})
		.catch((error: unknown) => {
			loadError = SnapflowError.fromUnknown(error);
		});

	$effect(() => {
		const instance = chart;
		if (!instance) return;
		instance.setOption(
			introApplied ? { ...option, animation: false } : option,
			{ notMerge: true }
		);
		introApplied = true;
	});

	return () => {
		cancelled = true;
		chart?.dispose();
		chart = undefined;
	};
}
</script>

{#if loadError}
	<FeedbackState tone="error" message={loadError.message} class={className} />
{:else}
	<div
		role="slider"
		tabindex="0"
		aria-label={cursor.label}
		aria-valuemin={0}
		aria-valuemax={lastIndex}
		aria-valuenow={readIndex}
		aria-valuetext={cursor.valueText(readIndex)}
		class={['rounded-md outline-none focus-visible:focus-ring', className]}
		onkeydown={handleKeydown}
		onblur={leaveCursor}
	>
		<div {@attach mountChart} aria-hidden="true" class="h-full w-full"></div>
	</div>
{/if}
