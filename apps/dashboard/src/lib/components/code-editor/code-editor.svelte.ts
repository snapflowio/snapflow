/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	autocompletion,
	type CompletionSource,
	completionKeymap,
} from '@codemirror/autocomplete';
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands';
import { yaml } from '@codemirror/lang-yaml';
import {
	HighlightStyle,
	StreamLanguage,
	syntaxHighlighting,
} from '@codemirror/language';
import { dockerFile } from '@codemirror/legacy-modes/mode/dockerfile';
import {
	javascript,
	json,
	typescript,
} from '@codemirror/legacy-modes/mode/javascript';
import { nginx } from '@codemirror/legacy-modes/mode/nginx';
import { properties } from '@codemirror/legacy-modes/mode/properties';
import { python } from '@codemirror/legacy-modes/mode/python';
import { shell } from '@codemirror/legacy-modes/mode/shell';
import { html } from '@codemirror/legacy-modes/mode/xml';
import { highlightSelectionMatches, searchKeymap } from '@codemirror/search';
import {
	Annotation,
	Compartment,
	EditorState,
	type Extension,
} from '@codemirror/state';
import {
	drawSelection,
	EditorView,
	highlightActiveLine,
	highlightActiveLineGutter,
	keymap,
	lineNumbers,
	placeholder as placeholderExtension,
} from '@codemirror/view';
import { tags } from '@lezer/highlight';
import { untrack } from 'svelte';
import type { Attachment } from 'svelte/attachments';

export const CodeEditorLanguage = {
	Plain: 'text',
	Yaml: 'yaml',
	Dockerfile: 'dockerfile',
	Dotenv: 'dotenv',
	Json: 'json',
	JavaScript: 'javascript',
	TypeScript: 'typescript',
	Nginx: 'nginx',
	Python: 'python',
	Shell: 'shellscript',
	Html: 'html',
} as const;

export type CodeEditorLanguage =
	(typeof CodeEditorLanguage)[keyof typeof CodeEditorLanguage];

export interface CodeEditorOptions {
	value: string;
	language: CodeEditorLanguage;
	readOnly: boolean;
	placeholder: string;
	ariaLabel: string;
	describedBy?: string;
	invalid?: boolean;
	completionSource?: CompletionSource;
	onChange: (value: string) => void;
	onView?: (view: EditorView | null) => void;
}

const loadedValue = Annotation.define<boolean>();

const LINE_COMMENT_TOKEN = '#';

const dotenvLanguage = StreamLanguage.define({
	...properties,
	languageData: { commentTokens: { line: LINE_COMMENT_TOKEN } },
});

const LANGUAGES: Record<CodeEditorLanguage, () => Extension> = {
	[CodeEditorLanguage.Plain]: () => [],
	[CodeEditorLanguage.Yaml]: yaml,
	[CodeEditorLanguage.Dockerfile]: () => StreamLanguage.define(dockerFile),
	[CodeEditorLanguage.Dotenv]: () => dotenvLanguage,
	[CodeEditorLanguage.Json]: () => StreamLanguage.define(json),
	[CodeEditorLanguage.JavaScript]: () => StreamLanguage.define(javascript),
	[CodeEditorLanguage.TypeScript]: () => StreamLanguage.define(typescript),
	[CodeEditorLanguage.Nginx]: () => StreamLanguage.define(nginx),
	[CodeEditorLanguage.Python]: () => StreamLanguage.define(python),
	[CodeEditorLanguage.Shell]: () => StreamLanguage.define(shell),
	[CodeEditorLanguage.Html]: () => StreamLanguage.define(html),
};

const highlightStyle = HighlightStyle.define([
	{
		tag: [tags.keyword, tags.propertyName, tags.definition(tags.propertyName)],
		color: 'var(--accent)',
	},
	{
		tag: [tags.string, tags.special(tags.string)],
		color: 'var(--text-success)',
	},
	{ tag: [tags.number, tags.bool, tags.null], color: 'var(--warning-text)' },
	{
		tag: [tags.comment, tags.lineComment, tags.blockComment],
		color: 'var(--text-subtle)',
	},
	{
		tag: [tags.punctuation, tags.operator, tags.separator, tags.meta],
		color: 'var(--text-muted)',
	},
	{ tag: tags.invalid, color: 'var(--text-error)' },
]);

const editorTheme = EditorView.theme({
	'&': {
		height: '100%',
		color: 'var(--text-body)',
		backgroundColor: 'transparent',
		fontSize: 'var(--text-xs)',
	},
	'&.cm-focused': { outline: 'none' },
	'.cm-scroller': {
		fontFamily: 'var(--font-mono)',
		lineHeight: 'var(--text-xs--line-height)',
	},
	'.cm-content': { caretColor: 'var(--text-primary)' },
	'.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--text-primary)' },
	'&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection':
		{ backgroundColor: 'var(--selection-muted)' },
	'.cm-gutters': {
		backgroundColor: 'transparent',
		color: 'var(--text-subtle)',
		border: 'none',
	},
	'.cm-activeLine': { backgroundColor: 'var(--surface-hover)' },
	'.cm-activeLineGutter': {
		backgroundColor: 'var(--surface-hover)',
		color: 'var(--text-muted)',
	},
	'.cm-selectionMatch': { backgroundColor: 'var(--surface-7)' },
	'.cm-placeholder': { color: 'var(--text-subtle)' },
	'.cm-tooltip': {
		backgroundColor: 'var(--floating)',
		color: 'var(--text-body)',
		border: '1px solid var(--border)',
		borderRadius: 'var(--radius-xl)',
		boxShadow: 'var(--shadow-floating)',
		padding: '0.375rem',
	},
	'.cm-tooltip.cm-tooltip-autocomplete > ul': {
		fontFamily: 'var(--font-mono)',
		fontSize: 'var(--text-xs)',
		minWidth: '12rem',
	},
	'.cm-tooltip.cm-tooltip-autocomplete > ul > li': {
		padding: '0.375rem 0.5rem',
		borderRadius: 'var(--radius-md)',
		color: 'var(--text-body)',
	},
	'.cm-tooltip-autocomplete ul li[aria-selected]': {
		backgroundColor: 'var(--surface-active)',
		color: 'var(--text-primary)',
	},
	'.cm-completionDetail, .cm-completionInfo': { color: 'var(--text-muted)' },
	'.cm-completionMatchedText': {
		textDecoration: 'none',
		color: 'var(--accent)',
	},
	'.cm-panels': {
		backgroundColor: 'var(--floating)',
		color: 'var(--text-body)',
		borderColor: 'var(--border)',
	},
});

const BASE_EXTENSIONS: readonly Extension[] = [
	lineNumbers(),
	highlightActiveLineGutter(),
	history(),
	drawSelection(),
	highlightActiveLine(),
	highlightSelectionMatches(),
	EditorView.lineWrapping,
	syntaxHighlighting(highlightStyle),
	editorTheme,
	keymap.of([
		...completionKeymap,
		...defaultKeymap,
		...historyKeymap,
		...searchKeymap,
	]),
];

function readOnlyExtension(readOnly: boolean): Extension {
	return [EditorState.readOnly.of(readOnly), EditorView.editable.of(!readOnly)];
}

function completionExtension(source: CompletionSource | undefined): Extension {
	return source ? autocompletion({ override: [source] }) : [];
}

function contentExtension({
	ariaLabel,
	describedBy,
	invalid = false,
	readOnly,
}: Pick<
	CodeEditorOptions,
	'ariaLabel' | 'describedBy' | 'invalid' | 'readOnly'
>): Extension {
	return EditorView.contentAttributes.of({
		'aria-label': ariaLabel,
		...(describedBy && { 'aria-describedby': describedBy }),
		...(invalid && { 'aria-invalid': 'true' }),
		...(readOnly && { 'aria-readonly': 'true', tabindex: '0' }),
	});
}

export function codeEditor(options: () => CodeEditorOptions): Attachment {
	return (parent) => {
		const language = new Compartment();
		const readOnly = new Compartment();
		const placeholder = new Compartment();
		const content = new Compartment();
		const completion = new Compartment();
		const initial = untrack(options);
		const view = new EditorView({
			parent,
			state: EditorState.create({
				doc: initial.value,
				extensions: [
					...BASE_EXTENSIONS,
					language.of(LANGUAGES[initial.language]()),
					readOnly.of(readOnlyExtension(initial.readOnly)),
					placeholder.of(placeholderExtension(initial.placeholder)),
					content.of(contentExtension(initial)),
					completion.of(completionExtension(initial.completionSource)),
					EditorView.updateListener.of((update) => {
						if (
							update.transactions.some(
								(transaction) =>
									transaction.docChanged && !transaction.annotation(loadedValue)
							)
						) {
							options().onChange(update.state.doc.toString());
						}
					}),
				],
			}),
		});

		initial.onView?.(view);

		const currentValue = $derived(options().value);

		$effect(() => {
			const current = view.state.doc;
			const next = view.state.toText(currentValue);
			if (next.eq(current)) return;
			view.dispatch({
				annotations: loadedValue.of(true),
				changes: { from: 0, to: current.length, insert: next },
			});
		});

		const currentLanguage = $derived(options().language);
		const currentReadOnly = $derived(options().readOnly);
		const currentPlaceholder = $derived(options().placeholder);
		const currentLabel = $derived(options().ariaLabel);
		const currentDescribedBy = $derived(options().describedBy);
		const currentInvalid = $derived(options().invalid);
		const currentCompletion = $derived(options().completionSource);

		$effect(() => {
			view.dispatch({
				effects: [
					language.reconfigure(LANGUAGES[currentLanguage]()),
					readOnly.reconfigure(readOnlyExtension(currentReadOnly)),
					placeholder.reconfigure(placeholderExtension(currentPlaceholder)),
					content.reconfigure(
						contentExtension({
							ariaLabel: currentLabel,
							describedBy: currentDescribedBy,
							invalid: currentInvalid,
							readOnly: currentReadOnly,
						})
					),
					completion.reconfigure(completionExtension(currentCompletion)),
				],
			});
		});

		return () => {
			initial.onView?.(null);
			view.destroy();
		};
	};
}
