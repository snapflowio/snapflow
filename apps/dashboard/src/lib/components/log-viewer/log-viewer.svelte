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
import type { ClassValue } from 'svelte/elements';

export type LogViewerStatus = 'ready' | 'waiting' | 'error';

export interface LogViewerProps {
	lines: readonly string[];
	status?: LogViewerStatus;
	errorMessage?: string;
	notice?: string;
	noticeRetrying?: boolean;
	onNoticeRetry?: () => unknown;
	filename?: string;
	emptyMessage?: string;
	query?: string;
	filters?: Snippet;
	following?: boolean;
	onToggleFollow?: () => void;
	class?: ClassValue;
}

export const LOG_REFRESH_FAILED_MESSAGE =
	'Could not load new lines. The log may be out of date.';
const DEFAULT_FILENAME = 'logs.txt';
const DEFAULT_EMPTY_MESSAGE = 'No logs yet';
const LINE_SEPARATOR = '\n';
const BOTTOM_THRESHOLD_PIXELS = 24;
const LATEST_PILL_OFFSET_PIXELS = 8;
const JUMP_TO_LATEST_LABEL = 'Jump to latest';
</script>

<script lang="ts">
import ArrowDown from '@lucide/svelte/icons/arrow-down';
import { watch } from 'runed';
import { cubicOut } from 'svelte/easing';
import { prefersReducedMotion } from 'svelte/motion';
import { fly } from 'svelte/transition';
import { scrollRegion } from '#lib/components/detail/scroll-region.ts';
import RefreshNotice from '#lib/components/feedback/refresh-notice.svelte';
import Chip from '#lib/components/ui/chip/chip.svelte';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import { MotionToken, motionDuration } from '#lib/components/ui/motion.ts';
import { downloadFile } from '#lib/utils/download-file.ts';
import { cn } from '#lib/utils/utils.ts';
import {
	countLevels,
	filterLogLines,
	type LogLevel,
	parseLogLines,
} from './log-line.ts';
import LogViewerLines from './log-viewer-lines.svelte';
import LogViewerToolbar from './log-viewer-toolbar.svelte';

let {
	lines,
	status = 'ready',
	errorMessage,
	notice,
	noticeRetrying,
	onNoticeRetry,
	filename = DEFAULT_FILENAME,
	emptyMessage = DEFAULT_EMPTY_MESSAGE,
	query = $bindable(''),
	filters,
	following = false,
	onToggleFollow,
	class: className,
}: LogViewerProps = $props();

let wrap = $state(false);
let level = $state<LogLevel | null>(null);
let body = $state<HTMLElement | null>(null);
let output = $state<LogViewerLines | null>(null);
const clipboard = new CopyToClipboard();

const parsed = $derived(parseLogLines(lines));
const visible = $derived(filterLogLines(parsed, query, level));
const levelCounts = $derived(countLevels(parsed));
const trimmedQuery = $derived(query.trim());
let atBottom = $state(true);
let pinned = $state(true);
let seenCount = $state(0);
let lastScrollTop = 0;
const paused = $derived(onToggleFollow !== undefined && !following);
const tailing = $derived(following && pinned);
const showsLatest = $derived(
	status !== 'error' &&
		visible.length > 0 &&
		!atBottom &&
		(paused || visible.length > seenCount)
);

function measure(): void {
	if (!body) return;
	atBottom =
		body.scrollHeight - body.scrollTop - body.clientHeight <=
		BOTTOM_THRESHOLD_PIXELS;
	seenCount = atBottom ? visible.length : Math.min(seenCount, visible.length);
}

function trackReader(): void {
	if (!body) return;
	const scrolledUp = body.scrollTop < lastScrollTop;
	lastScrollTop = body.scrollTop;
	measure();
	if (atBottom) pinned = true;
	else if (scrolledUp) pinned = false;
}

watch(
	() => following,
	() => {
		if (following) pinned = true;
	}
);

watch(
	() => [visible.length, tailing, body] as const,
	() => {
		const firstBatch = seenCount === 0;
		measure();
		if (tailing || firstBatch) seenCount = visible.length;
	}
);

function jumpToLatest(): void {
	pinned = true;
	output?.scrollToEdge('bottom');
	if (paused) onToggleFollow?.();
	body?.focus({ preventScroll: true });
}

function latestMotion(node: Element) {
	return fly(node, {
		y: LATEST_PILL_OFFSET_PIXELS,
		duration: prefersReducedMotion.current
			? 0
			: motionDuration(MotionToken.QUICK),
		easing: cubicOut,
	});
}

function allText(): string {
	return parsed.map(({ text }) => text).join(LINE_SEPARATOR);
}
</script>

<div
	class={cn(
		'flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-border bg-surface-3',
		className
	)}
>
	<LogViewerToolbar
		{filters}
		{following}
		{onToggleFollow}
		{query}
		matchCount={visible.length}
		{level}
		{levelCounts}
		{wrap}
		copied={clipboard.copied}
		onQueryChange={(next) => (query = next)}
		onLevelChange={(next) => (level = next)}
		onToggleWrap={() => (wrap = !wrap)}
		onCopy={() => void clipboard.copy(allText())}
		onDownload={() => downloadFile(allText(), filename)}
		onJumpTop={() => output?.scrollToEdge('top')}
		onJumpBottom={() => output?.scrollToEdge('bottom')}
	/>
	{#if notice}
		<RefreshNotice
			class="border-border border-b px-3 py-2"
			message={notice}
			retrying={noticeRetrying}
			onRetry={onNoticeRetry}
		/>
	{/if}
	<div class="relative flex min-h-0 flex-1 flex-col">
		<section
			bind:this={body}
			{...scrollRegion('Log output')}
			onscroll={trackReader}
			class="ph-no-capture min-h-0 flex-1 overflow-auto py-2 font-mono text-(--text-body) text-xs leading-5 outline-none focus-visible:focus-ring-inset"
		>
			{#if status === 'error'}
				<p role="alert" class="px-3 py-2 text-(--text-error)">
					{`Couldn't load the logs: ${errorMessage ?? 'unknown error'}`}
				</p>
			{:else if status === 'waiting' && parsed.length === 0}
				<p class="px-3 py-2 text-(--text-muted)">Waiting for logs…</p>
			{:else if parsed.length === 0}
				<p class="px-3 py-2 text-(--text-muted)">{emptyMessage}</p>
			{:else if visible.length === 0}
				<p class="px-3 py-2 text-(--text-muted)">
					{trimmedQuery
						? `No lines match "${trimmedQuery}"`
						: 'No lines at this level'}
				</p>
			{:else}
				{#key wrap}
					<LogViewerLines
						bind:this={output}
						lines={visible}
						{wrap}
						following={tailing}
						viewport={body}
					/>
				{/key}
			{/if}
		</section>
		{#if showsLatest}
			<div
				transition:latestMotion
				class="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center"
			>
				<Chip
					size="compact"
					variant="secondary"
					leftIcon={ArrowDown}
					class="pointer-events-auto shadow-(--shadow-medium)"
					onclick={jumpToLatest}
				>
					{JUMP_TO_LATEST_LABEL}
				</Chip>
			</div>
		{/if}
	</div>
</div>
