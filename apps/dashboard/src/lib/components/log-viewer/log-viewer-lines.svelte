<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const LINE_HEIGHT_PIXELS = 20;
const LINE_OVERSCAN = 20;
const LEVEL_CLASS = {
	error: 'border-l-2 border-(--destructive) bg-(--destructive)/15',
	warn: 'border-l-2 border-(--warning) bg-(--warning)/10',
	info: 'border-l-2 border-transparent',
} as const;

const estimateLineSize = () => LINE_HEIGHT_PIXELS;
</script>

<script lang="ts">
import { watch } from 'runed';
import { VirtualList } from '#lib/components/ui/virtual-list.svelte.ts';
import { cn } from '#lib/utils/utils.ts';
import type { LogLine } from './log-line.ts';

interface LogViewerLinesProps {
	lines: readonly LogLine[];
	wrap: boolean;
	following: boolean;
	viewport: HTMLElement | null;
}

let { lines, wrap, following, viewport }: LogViewerLinesProps = $props();

const list = new VirtualList(() => ({
	count: lines.length,
	estimateSize: estimateLineSize,
	getItemKey: (index) => lines[index]?.number ?? index,
	overscan: LINE_OVERSCAN,
	scrollElement: viewport,
}));

watch(
	() => [following, lines, viewport] as const,
	() => {
		if (following && viewport) scrollToEdge('bottom');
	}
);

export function scrollToEdge(edge: 'top' | 'bottom'): void {
	if (edge === 'top') list.scrollToIndex(0, { align: 'start' });
	else list.scrollToIndex(lines.length - 1, { align: 'end' });
}
</script>

<div class="relative" style:height={`${list.totalSize}px`}>
	{#each list.items as row (row.key)}
		{const line = $derived(lines[row.index])}
		{#if line}
			<div
				{@attach wrap && list.measure}
				data-index={row.index}
				class={cn(
					'absolute top-0 left-0 grid w-full grid-cols-[3rem_auto_minmax(0,1fr)] gap-x-2 px-1',
					LEVEL_CLASS[line.level]
				)}
				style:transform={`translateY(${row.start}px)`}
			>
				<span class="select-none text-right text-(--text-muted) tabular-nums"
					>{line.number}</span
				>
				<span aria-hidden="true"></span>
				<span
					class={wrap
						? 'whitespace-pre-wrap break-all'
						: 'overflow-hidden text-clip whitespace-pre'}
					>{line.text}</span
				>
			</div>
		{/if}
	{/each}
</div>
