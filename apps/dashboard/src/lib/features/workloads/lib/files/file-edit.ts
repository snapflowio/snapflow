/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CodeEditorLanguage } from '#lib/components/code-editor/code-editor.svelte.ts';
import { getCodeLanguage } from './highlighter.ts';

const LINE_FEED = '\n';
const WINDOWS_LINE_BREAK = '\r\n';
const ANY_LINE_BREAK = /\r\n?|\n/g;
const INI_LANGUAGE = 'ini';

const EDITOR_LANGUAGES: ReadonlyMap<string, CodeEditorLanguage> = new Map([
	...Object.values(CodeEditorLanguage).map(
		(language) => [language, language] as const
	),
	[INI_LANGUAGE, CodeEditorLanguage.Dotenv],
]);

export function editorLanguage(path: string): CodeEditorLanguage {
	return (
		EDITOR_LANGUAGES.get(getCodeLanguage(path) ?? '') ??
		CodeEditorLanguage.Plain
	);
}

function lineBreakOf(content: string): string {
	return content.includes(WINDOWS_LINE_BREAK) ? WINDOWS_LINE_BREAK : LINE_FEED;
}

export function toEditorText(content: string): string {
	return content.replace(ANY_LINE_BREAK, LINE_FEED);
}

export function fromEditorText(text: string, original: string): string {
	return text.replaceAll(LINE_FEED, lineBreakOf(original));
}

export function survivesEditing(content: string): boolean {
	return fromEditorText(toEditorText(content), content) === content;
}
