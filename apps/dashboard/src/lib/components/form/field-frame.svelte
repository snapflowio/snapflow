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
import type { SettingsRowLayout } from '#lib/components/settings/settings-row.svelte';
import type { FieldContent } from './field-content.svelte';

export type FieldLayout = Extract<
	SettingsRowLayout,
	'inline' | 'split' | 'stacked'
>;

interface FieldControlState {
	invalid: boolean;
	describedBy: string | undefined;
	labelId: string;
}

interface FieldFrameProps {
	id: string;
	label: FieldContent;
	labelExtra?: Snippet;
	hint?: FieldContent;
	errors?: readonly unknown[];
	layout?: FieldLayout;
	class?: ClassValue;
	control: Snippet<[FieldControlState]>;
}
</script>

<script lang="ts">
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import Label from '#lib/components/ui/label.svelte';
import FieldContentView from './field-content.svelte';
import FieldError from './field-error.svelte';
import { firstFieldError } from './field-errors.ts';
import {
	FIELD_HINT_CLASS,
	fieldClass,
	fieldLabelClass,
} from './field-layout.ts';
import { hasFieldRows } from './field-rows.ts';

let {
	id,
	label,
	labelExtra,
	hint,
	errors = [],
	layout = 'split',
	class: className,
	control,
}: FieldFrameProps = $props();

const rows = hasFieldRows();
const errorId = $derived(`${id}-error`);
const hintId = $derived(`${id}-hint`);
const errorMessage = $derived(firstFieldError(errors));
const labelId = $derived(`${id}-label`);
const controlState = $derived.by((): FieldControlState => {
	const messageIds = [
		errorMessage && errorId,
		hint && (rows || !errorMessage) && hintId,
	].filter(Boolean);
	return {
		invalid: Boolean(errorMessage),
		describedBy: messageIds.join(' ') || undefined,
		labelId,
	};
});
</script>

{#if rows}
	<SettingsRow
		for={id}
		{labelId}
		{label}
		description={hint}
		descriptionId={hintId}
		{errorId}
		error={errorMessage}
		{layout}
		class={className}
	>
		<div
			class={[
				'flex w-full min-w-0 flex-col gap-2',
				layout === 'split' && '@xl/settings-row:items-end',
			]}
		>
			{@render control(controlState)}
			{#if labelExtra}
				<div class="flex">{@render labelExtra()}</div>
			{/if}
		</div>
	</SettingsRow>
{:else}
	<div class={[fieldClass(), className]}>
		<div class="flex items-center justify-between gap-3">
			<Label id={labelId} for={id} class={fieldLabelClass(controlState.invalid)}
				><FieldContentView content={label} /></Label
			>
			{@render labelExtra?.()}
		</div>
		{@render control(controlState)}
		{#if hint && !errorMessage}
			<p id={hintId} class={FIELD_HINT_CLASS}>
				<FieldContentView content={hint} />
			</p>
		{/if}
		<FieldError id={errorId} {errors} />
	</div>
{/if}
