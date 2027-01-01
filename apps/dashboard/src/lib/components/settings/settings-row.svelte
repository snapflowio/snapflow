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
import type { FieldContent } from '#lib/components/form/field-content.svelte';

export type SettingsRowLayout = 'inline' | 'toggle' | 'split' | 'stacked';

export interface SettingsRowProps {
	label: FieldContent;
	description?: FieldContent;
	labelId?: string;
	descriptionId?: string;
	errorId?: string;
	info?: string;
	for?: string;
	layout?: SettingsRowLayout;
	control?: Snippet<[string, string | undefined]>;
	children?: Snippet;
	disabledReason?: string | null;
	error?: string | null;
	class?: ClassValue;
}

const LAYOUT_CLASS: Record<SettingsRowLayout, string> = {
	inline:
		'flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 @lg/settings-row:flex-nowrap',
	toggle: 'flex items-center justify-between gap-x-8',
	split:
		'flex flex-col gap-x-12 gap-y-2 @xl/settings-row:grid @xl/settings-row:grid-cols-[minmax(12rem,1fr)_minmax(14rem,1fr)] @xl/settings-row:items-start',
	stacked: 'flex flex-col gap-y-4',
};

const LABEL_CLASS: Record<SettingsRowLayout, string> = {
	inline: 'min-w-0 flex-[1_1_10rem]',
	toggle: 'flex-1',
	split: 'w-full @xl/settings-row:pt-2',
	stacked: '',
};

const DETAIL_LABEL_CLASS = 'min-w-0 max-w-full';

const CONTROL_CLASS: Record<SettingsRowLayout, string> = {
	inline:
		'flex min-w-0 max-w-full flex-wrap items-center gap-2 text-(--text-primary) text-sm @lg/settings-row:max-w-2/3 @lg/settings-row:shrink-0 @lg/settings-row:justify-end @lg/settings-row:text-right',
	toggle: 'flex shrink-0 items-center',
	split:
		'flex w-full min-w-0 items-center @xl/settings-row:min-h-9 @xl/settings-row:justify-end',
	stacked: 'min-w-0',
};
</script>

<script lang="ts">
import FieldContentView from '#lib/components/form/field-content.svelte';
import InfoTooltip from '#lib/components/page/info-tooltip.svelte';
import Label from '#lib/components/ui/label.svelte';
import { cn } from '#lib/utils/utils.ts';

let {
	label,
	labelId,
	description,
	descriptionId,
	errorId,
	info,
	for: controlId,
	layout = 'inline',
	control,
	children,
	disabledReason,
	error: errorText,
	class: className,
}: SettingsRowProps = $props();

const generatedId = $props.id();
const messageId = $derived(errorId ?? `${generatedId}-message`);
const descriptionTarget = $derived(
	descriptionId ?? `${generatedId}-description`
);
const reasonId = `${generatedId}-reason`;
const describedBy = $derived(
	[
		description && descriptionTarget,
		disabledReason && reasonId,
		errorText && messageId,
	]
		.filter(Boolean)
		.join(' ') || undefined
);
const labelTarget = $derived(controlId ?? (control ? generatedId : undefined));
const detail = $derived(
	layout === 'inline' && !(labelTarget || labelId || description)
);
</script>

<div
	data-settings-row={detail ? 'detail' : 'setting'}
	class={cn('@container/settings-row', className)}
>
	<div class={LAYOUT_CLASS[layout]}>
		<div
			class={cn(
				'flex min-w-0 flex-col gap-0.5',
				detail ? DETAIL_LABEL_CLASS : LABEL_CLASS[layout]
			)}
		>
			<div class="flex min-w-0 items-center gap-1.5">
				{#if labelTarget}
					<Label id={labelId} for={labelTarget} class="leading-5"
						><FieldContentView content={label} /></Label
					>
				{:else}
					<span
						id={labelId}
						data-row-label=""
						class="font-medium text-(--text-primary) text-sm leading-5"
						><FieldContentView content={label} /></span
					>
				{/if}
				{#if info}
					<InfoTooltip
						content={info}
						label={typeof label === 'string' ? `About ${label}` : undefined}
					/>
				{/if}
			</div>
			{#if description}
				<p
					id={descriptionTarget}
					class="text-pretty text-(--text-muted) text-sm"
				>
					<FieldContentView content={description} />
				</p>
			{/if}
			{#if disabledReason}
				<p id={reasonId} class="text-pretty text-(--text-muted) text-sm">
					{disabledReason}
				</p>
			{/if}
			{#if errorText}
				<p
					id={messageId}
					role="alert"
					class="font-medium text-(--text-error) text-sm"
				>
					{errorText}
				</p>
			{/if}
		</div>
		<div class={CONTROL_CLASS[layout]}>
			{#if control}
				{@render control(labelTarget ?? generatedId, describedBy)}
			{:else}
				{@render children?.()}
			{/if}
		</div>
	</div>
</div>
