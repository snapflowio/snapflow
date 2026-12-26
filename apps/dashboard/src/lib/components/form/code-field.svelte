<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { CodeEditorProps } from '#lib/components/code-editor/code-editor.svelte';

interface CodeFieldProps
	extends Pick<
		CodeEditorProps,
		'language' | 'placeholder' | 'readOnly' | 'class'
	> {
	label: string;
}
</script>

<script lang="ts">
import CodeEditor from '#lib/components/code-editor/code-editor.svelte';
import SettingsRow from '#lib/components/settings/settings-row.svelte';
import { firstFieldError } from './field-errors.ts';
import { useFieldContext } from './form-context.ts';

let { label, ...editor }: CodeFieldProps = $props();

const field = useFieldContext<string>();
const fieldId = $props.id();
const errorId = `${fieldId}-error`;
const errorText = $derived(firstFieldError(field.state.meta.errors));
</script>

<SettingsRow {label} layout="stacked" {errorId} error={errorText}>
	<CodeEditor
		bind:value={() => field.state.value, field.handleChange}
		ariaLabel={label}
		describedBy={errorText && errorId}
		invalid={Boolean(errorText)}
		{...editor}
	/>
</SettingsRow>
