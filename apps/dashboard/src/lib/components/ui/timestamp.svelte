<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { ClassValue } from 'svelte/elements';
import { DISPLAY_LOCALE } from '#lib/utils/format.ts';

export interface TimestampProps {
	value: string | Date;
	class?: ClassValue;
}

const PREVIEW_OPEN_DELAY_MS = 300;

const UTC_FORMAT = new Intl.DateTimeFormat(DISPLAY_LOCALE, {
	year: 'numeric',
	month: 'short',
	day: 'numeric',
	hour: 'numeric',
	minute: '2-digit',
	second: '2-digit',
	timeZone: 'UTC',
	timeZoneName: 'short',
});
</script>

<script lang="ts">
import { formatTimestamp } from '#lib/components/resource/table/time-cell.ts';
import { CopyToClipboard } from '#lib/components/ui/clipboard/copy-to-clipboard.svelte.ts';
import Popover from '#lib/components/ui/popover/popover.svelte';
import PopoverContent from '#lib/components/ui/popover/popover-content.svelte';
import PopoverTrigger from '#lib/components/ui/popover/popover-trigger.svelte';
import { minuteClock } from '#lib/utils/clock.svelte.ts';
import { formatDateTime } from '#lib/utils/format.ts';
import { cn } from '#lib/utils/utils.ts';

let { value, class: className }: TimestampProps = $props();

const clipboard = new CopyToClipboard();
let copiedRow = $state<string | null>(null);

const date = $derived(value instanceof Date ? value : new Date(value));
const label = $derived(formatTimestamp(date, new Date(minuteClock.now)));
const rows = $derived([
	{ id: 'local', label: 'Local', text: formatDateTime(date) },
	{ id: 'utc', label: 'UTC', text: UTC_FORMAT.format(date) },
	{
		id: 'unix',
		label: 'Unix',
		text: String(Math.floor(date.getTime() / MILLISECONDS_PER_SECOND)),
	},
]);

async function copyRow(id: string, text: string): Promise<void> {
	if (await clipboard.copy(text)) copiedRow = id;
}
</script>

<Popover>
	<PopoverTrigger openOnHover openDelay={PREVIEW_OPEN_DELAY_MS}>
		{#snippet child({ props })}
			<button
				{...props}
				type="button"
				class={cn(
					'-my-0.5 min-h-6 min-w-0 max-w-full cursor-default truncate rounded-xs text-(--text-muted) text-sm tabular-nums outline-none focus-visible:focus-ring',
					className
				)}
			>
				<time datetime={date.toISOString()}>{label}</time>
			</button>
		{/snippet}
	</PopoverTrigger>
	<PopoverContent label="Exact time" class="flex min-w-56 flex-col p-1">
		{#each rows as row (row.id)}
			<button
				type="button"
				class="flex h-7 cursor-pointer items-center justify-between gap-4 rounded-md px-2 text-left text-[13px] outline-none hover-hover:bg-surface-active focus-visible:focus-ring-inset"
				onclick={() => void copyRow(row.id, row.text)}
			>
				<span class="text-(--text-subtle)">{row.label}</span>
				<span class="font-mono text-(--text-primary) text-xs tabular-nums">
					{clipboard.copied && copiedRow === row.id ? 'Copied' : row.text}
				</span>
			</button>
		{/each}
	</PopoverContent>
</Popover>
