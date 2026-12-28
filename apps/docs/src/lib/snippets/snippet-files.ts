/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CODE_LANGUAGES, type CodeLanguage } from '../../config/code-languages';
import { parseSnippetPath } from './snippet-id';

const SNIPPET_SOURCES = import.meta.glob<string>(
	'/snippets/**/*.{ts,sh,ps1,txt}',
	{
		query: '?raw',
		import: 'default',
		eager: true,
	}
);

export interface SnippetFile {
	readonly fileName: string;
	readonly code: string;
}

export interface LanguageSnippet extends SnippetFile {
	readonly language: CodeLanguage;
}

export interface ShellSnippetFile extends SnippetFile {
	readonly highlight: string;
}

export interface SnippetSet {
	readonly languages: readonly LanguageSnippet[];
	readonly shell?: ShellSnippetFile;
	readonly output?: SnippetFile;
}

interface MutableSnippetSet {
	languages: LanguageSnippet[];
	shell?: ShellSnippetFile;
	output?: SnippetFile;
}

function languageOrder(snippet: LanguageSnippet): number {
	return CODE_LANGUAGES.findIndex(({ id }) => id === snippet.language.id);
}

function collectSnippets(): ReadonlyMap<string, SnippetSet> {
	const sets = new Map<string, MutableSnippetSet>();
	for (const [path, source] of Object.entries(SNIPPET_SOURCES)) {
		const { id, fileName, kind } = parseSnippetPath(path);
		const file = { fileName, code: source.trimEnd() };
		const set = sets.get(id) ?? { languages: [] };
		sets.set(id, set);
		if (kind.type === 'language') {
			set.languages.push({ ...file, language: kind.language });
		} else if (kind.type === 'shell') {
			set.shell = { ...file, highlight: kind.shell.highlight };
		} else {
			set.output = file;
		}
	}
	for (const set of sets.values()) {
		set.languages.sort(
			(left, right) => languageOrder(left) - languageOrder(right)
		);
	}
	return sets;
}

const SNIPPETS = collectSnippets();

export function snippetIds(): string[] {
	return [...SNIPPETS.keys()];
}

export function snippetFiles(id: string): SnippetSet {
	const set = SNIPPETS.get(id);
	if (!set) {
		throw new Error(
			`Code sample "${id}" has no files under apps/docs/snippets/${id}.*`
		);
	}
	return set;
}
