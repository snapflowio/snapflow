/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { glob } from 'node:fs/promises';
import { resolve } from 'node:path';
import { CODE_LANGUAGES } from '../../src/config/code-languages';
import { parseSnippetPath } from '../../src/lib/snippets/snippet-id';
import type { TextLine } from './page-text';
import { SNIPPETS_DIRECTORY } from './paths';
import { type Finding, Severity } from './report';

const SNIPPET_FILES = '**/*.{ts,sh,ps1,txt}';
const CODE_SAMPLE_TAG = /<CodeSample\s[^>]*?\bid=(["'])([^"']+)\1/g;

interface SnippetKinds {
	readonly languages: Set<string>;
	shell: boolean;
}

export type SnippetIndex = ReadonlyMap<string, SnippetKinds>;

export async function snippetIndex(): Promise<SnippetIndex> {
	const index = new Map<string, SnippetKinds>();
	for await (const file of glob(SNIPPET_FILES, { cwd: SNIPPETS_DIRECTORY })) {
		const { id, kind } = parseSnippetPath(resolve(SNIPPETS_DIRECTORY, file));
		const entry = index.get(id) ?? { languages: new Set(), shell: false };
		index.set(id, entry);
		if (kind.type === 'language') entry.languages.add(kind.language.id);
		if (kind.type === 'shell') entry.shell = true;
	}
	return index;
}

function sampleFindings(
	path: string,
	line: number,
	id: string,
	index: SnippetIndex
): Finding[] {
	const finding = (rule: string, message: string): Finding => ({
		path,
		line,
		rule,
		message,
		severity: Severity.ERROR,
	});
	const entry = index.get(id);
	if (!entry) {
		return [
			finding(
				'code-sample-missing',
				`CodeSample "${id}" has no files under apps/docs/snippets/${id}.*`
			),
		];
	}
	if (entry.shell && entry.languages.size === 0) return [];
	return CODE_LANGUAGES.filter(
		({ id: language, required }) => required && !entry.languages.has(language)
	).map(({ label, extension }) =>
		finding(
			'code-sample-language',
			`CodeSample "${id}" has no ${label} file (snippets/${id}${extension}).`
		)
	);
}

export function codeSampleFindings(
	path: string,
	prose: readonly TextLine[],
	index: SnippetIndex
): Finding[] {
	return prose.flatMap(({ line, text }) =>
		[...text.matchAll(CODE_SAMPLE_TAG)].flatMap(([, , id]) =>
			id ? sampleFindings(path, line, id, index) : []
		)
	);
}
