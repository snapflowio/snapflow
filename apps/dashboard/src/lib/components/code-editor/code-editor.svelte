<!--
  ~ Copyright (c) 2026 Snapflow. All rights reserved.
  ~
  ~ Snapflow is licensed under the GNU Affero General Public License v3.0.
  ~ You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
  ~
  ~ SPDX-License-Identifier: AGPL-3.0
-->

<script lang="ts" module>
import type { CompletionSource } from '@codemirror/autocomplete';
import type { EditorView } from '@codemirror/view';
import type { ClassValue } from 'svelte/elements';
import type { CodeEditorLanguage } from './code-editor.svelte.ts';

export interface CodeEditorProps {
	value?: string;
	language: CodeEditorLanguage;
	ariaLabel: string;
	describedBy?: string;
	invalid?: boolean;
	readOnly?: boolean;
	placeholder?: string;
	completionSource?: CompletionSource;
	view?: EditorView | null;
	class?: ClassValue;
}
</script>

<script lang="ts">
import { chipFieldSurfaceClass } from '#lib/components/ui/chip/chip-chrome.ts';
import { cn } from '#lib/utils/utils.ts';
import { codeEditor } from './code-editor.svelte.ts';

let {
	value = $bindable(''),
	language,
	ariaLabel,
	describedBy,
	invalid = false,
	readOnly = false,
	placeholder = '',
	completionSource,
	view = $bindable(null),
	class: className,
}: CodeEditorProps = $props();
</script>

<div
	class={cn(
		chipFieldSurfaceClass,
		'ph-no-capture min-h-0 overflow-hidden rounded-xl py-2 focus-within:border-(--accent-fill) focus-within:ring-[3px] focus-within:ring-(--accent-fill)/40',
		invalid && 'border-(--text-error)/60',
		className
	)}
	{@attach codeEditor(() => ({
		value,
		language,
		readOnly,
		placeholder,
		ariaLabel,
		describedBy,
		invalid,
		completionSource,
		onChange: (next) => {
			value = next;
		},
		onView: (next) => {
			view = next;
		},
	}))}
></div>
