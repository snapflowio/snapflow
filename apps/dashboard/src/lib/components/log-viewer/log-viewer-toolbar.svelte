<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
const ALL_LEVELS = 'all';
const MORE_LABEL = 'More log actions';
const JUMP_TOP_LABEL = 'Jump to top';
const JUMP_BOTTOM_LABEL = 'Jump to bottom';
const COPY_LABEL = 'Copy all';
const COPIED_LABEL = 'Copied';
const DOWNLOAD_LABEL = 'Download';
const WRAP_LABEL = 'Wrap lines';
const UNWRAP_LABEL = 'Stop wrapping lines';
const MENU_ALIGN = 'end';
const LEVEL_LABEL: Readonly<Record<LogLevel, string>> = {
	error: 'Errors',
	warn: 'Warnings',
	info: 'Other lines',
};
</script>

<script lang="ts">
import { Debounced, watch } from 'runed';
import type { Snippet } from 'svelte';
import { announcer } from '#lib/components/ui/announcer/announcer.svelte.ts';
import ChipDropdown from '#lib/components/ui/chip/chip-dropdown.svelte';
import ChipInput from '#lib/components/ui/chip/chip-input.svelte';
import DropdownMenu from '#lib/components/ui/dropdown-menu/dropdown-menu.svelte';
import DropdownMenuContent from '#lib/components/ui/dropdown-menu/dropdown-menu-content.svelte';
import DropdownMenuItem from '#lib/components/ui/dropdown-menu/dropdown-menu-item.svelte';
import DropdownMenuSeparator from '#lib/components/ui/dropdown-menu/dropdown-menu-separator.svelte';
import { MENU_LABEL_CLASS } from '#lib/components/ui/dropdown-menu/dropdown-menu-styles.ts';
import DropdownMenuTrigger from '#lib/components/ui/dropdown-menu/dropdown-menu-trigger.svelte';
import IconButton, {
	iconButtonVariants,
} from '#lib/components/ui/icon-button.svelte';
import { SEARCH_DEBOUNCE_MILLISECONDS } from '#lib/routing/search-params.svelte.ts';
import { formatCount } from '#lib/utils/format.ts';
import ArrowDownToLine from '~icons/keyline-icons/arrow-down-to-line-two-tone';
import ArrowUpToLine from '~icons/keyline-icons/arrow-up-to-line-two-tone';
import Check from '~icons/keyline-icons/check-two-tone';
import Copy from '~icons/keyline-icons/copy-two-tone';
import Download from '~icons/keyline-icons/download-two-tone';
import MoreHorizontal from '~icons/keyline-icons/more-horizontal-two-tone';
import Pause from '~icons/keyline-icons/pause-two-tone';
import Play from '~icons/keyline-icons/play-two-tone';
import Search from '~icons/keyline-icons/search-two-tone';
import TextWrap from '~icons/keyline-icons/text-wrap-two-tone';
import { LOG_LEVELS, type LogLevel } from './log-line.ts';

interface LogViewerToolbarProps {
	filters?: Snippet;
	following?: boolean;
	onToggleFollow?: () => void;
	query: string;
	matchCount: number;
	level: LogLevel | null;
	levelCounts: Readonly<Record<LogLevel, number>>;
	wrap: boolean;
	copied: boolean;
	onQueryChange: (query: string) => void;
	onLevelChange: (level: LogLevel | null) => void;
	onToggleWrap: () => void;
	onCopy: () => void;
	onDownload: () => void;
	onJumpTop: () => void;
	onJumpBottom: () => void;
}

let {
	filters,
	following = false,
	onToggleFollow,
	query,
	matchCount,
	level,
	levelCounts,
	wrap,
	copied,
	onQueryChange,
	onLevelChange,
	onToggleWrap,
	onCopy,
	onDownload,
	onJumpTop,
	onJumpBottom,
}: LogViewerToolbarProps = $props();

const levelOptions = $derived([
	{ value: ALL_LEVELS, label: 'All levels' },
	...LOG_LEVELS.map((value) => ({
		value,
		label: `${LEVEL_LABEL[value]} (${formatCount(levelCounts[value])})`,
	})),
]);
const wrapLabel = $derived(wrap ? UNWRAP_LABEL : WRAP_LABEL);
const copyLabel = $derived(copied ? COPIED_LABEL : COPY_LABEL);
const moreTriggerClass = iconButtonVariants({ size: 'md' });
const matches = $derived(
	`${formatCount(matchCount)} ${matchCount === 1 ? 'match' : 'matches'}`
);
const matchLabel = $derived(query.trim() ? matches : '');
const settledFilter = new Debounced(
	() => ({ query: query.trim(), level }),
	SEARCH_DEBOUNCE_MILLISECONDS
);

watch(
	() => settledFilter.current,
	(filter) => {
		if (filter.query || filter.level) announcer.announce(matches);
	},
	{ lazy: true }
);
</script>

<div
	class="@container/log-toolbar flex shrink-0 flex-wrap items-center gap-2 border-border border-b px-4 py-3"
>
	{@render filters?.()}
	<ChipDropdown
		size="compact"
		aria-label="Log level"
		options={levelOptions}
		value={level ?? ALL_LEVELS}
		onChange={(value: string) =>
			onLevelChange(LOG_LEVELS.find((option) => option === value) ?? null)}
	/>
	<ChipInput
		icon={Search}
		class="h-8 min-w-20 max-w-60 flex-1 rounded-full"
		value={query}
		clearable
		placeholder="Search logs"
		aria-label="Search logs"
		oninput={(event) => onQueryChange(event.currentTarget.value)}
	/>
	{#if matchLabel}
		<span
			class="hidden shrink-0 whitespace-nowrap text-(--text-muted) text-xs tabular-nums @md/log-toolbar:inline"
		>
			{matchLabel}
		</span>
	{/if}
	<div
		class="ml-auto flex shrink-0 items-center gap-1 @max-md/log-toolbar:[&_[data-icon-button]]:size-7"
	>
		{#if onToggleFollow}
			<IconButton
				size="md"
				label={following ? 'Pause logs' : 'Resume logs'}
				icon={following ? Pause : Play}
				onclick={onToggleFollow}
			/>
		{/if}
		<div class="hidden items-center gap-1 @md/log-toolbar:flex">
			<IconButton
				size="md"
				label={wrapLabel}
				icon={TextWrap}
				onclick={onToggleWrap}
			/>
			<IconButton
				size="md"
				label={COPY_LABEL}
				tooltipContent={copyLabel}
				icon={copied ? Check : Copy}
				onclick={onCopy}
			/>
			<IconButton
				size="md"
				label={DOWNLOAD_LABEL}
				icon={Download}
				onclick={onDownload}
			/>
			<IconButton
				size="md"
				label={JUMP_TOP_LABEL}
				icon={ArrowUpToLine}
				onclick={onJumpTop}
			/>
			<IconButton
				size="md"
				label={JUMP_BOTTOM_LABEL}
				icon={ArrowDownToLine}
				onclick={onJumpBottom}
			/>
		</div>
		<div class="flex @md/log-toolbar:hidden">
			<DropdownMenu>
				<DropdownMenuTrigger>
					{#snippet child({ props })}
						<button
							{...props}
							type="button"
							aria-label={MORE_LABEL}
							data-icon-button=""
							class={moreTriggerClass}
						>
							<MoreHorizontal class="size-4 shrink-0" />
						</button>
					{/snippet}
				</DropdownMenuTrigger>
				<DropdownMenuContent align={MENU_ALIGN}>
					<DropdownMenuItem onSelect={onJumpTop}>
						<ArrowUpToLine />
						<span class={MENU_LABEL_CLASS}>{JUMP_TOP_LABEL}</span>
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={onJumpBottom}>
						<ArrowDownToLine />
						<span class={MENU_LABEL_CLASS}>{JUMP_BOTTOM_LABEL}</span>
					</DropdownMenuItem>
					<DropdownMenuSeparator />
					<DropdownMenuItem onSelect={onDownload}>
						<Download />
						<span class={MENU_LABEL_CLASS}>{DOWNLOAD_LABEL}</span>
					</DropdownMenuItem>
					<DropdownMenuItem closeOnSelect={false} onSelect={onCopy}>
						{#if copied}
							<Check />
						{:else}
							<Copy />
						{/if}
						<span class={MENU_LABEL_CLASS}>{copyLabel}</span>
					</DropdownMenuItem>
					<DropdownMenuItem onSelect={onToggleWrap}>
						<TextWrap />
						<span class={MENU_LABEL_CLASS}>{wrapLabel}</span>
					</DropdownMenuItem>
				</DropdownMenuContent>
			</DropdownMenu>
		</div>
	</div>
</div>
