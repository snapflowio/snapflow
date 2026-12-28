/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { glob, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { TextLine } from './page-text';
import { REPO_ROOT } from './paths';
import { type Finding, Severity } from './report';
import { firstColumnCells } from './tables';

const MESSAGE_HEADER = 'Message';
const CODE_SPAN = /`([^`]+)`/g;
const EXAMPLE_VALUE = /\*[^*]+\*/g;
const PLACEHOLDER = '...';
const MARKDOWN_ESCAPE = /\\(.)/g;
const SOURCE_QUOTE_ESCAPE = /\\(['"`])|'(')/g;
const SOURCE_STRING_JOIN = /['"`]\s*\+\s*['"`]/g;
const WHITESPACE = /\s+/g;
const PLACEHOLDER_SOURCE_PATTERN = '.{1,160}?';

const sourceTexts = new Map<string, Promise<string>>();

function collapse(text: string): string {
	return text.replace(WHITESPACE, ' ').trim();
}

async function readSource(path: string): Promise<string> {
	const text = await readFile(path, 'utf8');
	return collapse(
		text.replace(SOURCE_STRING_JOIN, '').replace(SOURCE_QUOTE_ESCAPE, '$1$2')
	);
}

async function sourcesText(sources: readonly string[]): Promise<string[]> {
	const texts: Promise<string>[] = [];
	for (const source of sources) {
		for await (const entry of glob([source, `${source}/**`], {
			cwd: REPO_ROOT,
			withFileTypes: true,
		})) {
			if (!entry.isFile()) continue;
			const path = resolve(entry.parentPath, entry.name);
			const cached = sourceTexts.get(path) ?? readSource(path);
			sourceTexts.set(path, cached);
			texts.push(cached);
		}
	}
	return Promise.all(texts);
}

function quotedMessages(cell: string): string[] {
	const codeSpans = Array.from(cell.matchAll(CODE_SPAN), ([, code]) => code);
	return codeSpans.length > 0
		? codeSpans
		: [cell.replace(EXAMPLE_VALUE, PLACEHOLDER).replace(MARKDOWN_ESCAPE, '$1')];
}

function messagePattern(message: string): RegExp | undefined {
	const parts = message.split(PLACEHOLDER).map(collapse).filter(Boolean);
	return parts.length > 0
		? new RegExp(
				parts
					.map((part) => RegExp.escape(part))
					.join(PLACEHOLDER_SOURCE_PATTERN),
				'u'
			)
		: undefined;
}

export async function quotedMessageFindings(
	path: string,
	prose: readonly TextLine[],
	rawLines: readonly string[],
	data: Readonly<Record<string, unknown>>
): Promise<Finding[]> {
	const rows = firstColumnCells(prose, rawLines, MESSAGE_HEADER);
	if (rows.length === 0 || !Array.isArray(data.sources)) return [];
	const texts = await sourcesText(
		data.sources.filter((source) => typeof source === 'string')
	);
	return rows.flatMap(({ line, text }) =>
		quotedMessages(text)
			.filter((message) => {
				const pattern = messagePattern(message);
				return pattern && !texts.some((source) => pattern.test(source));
			})
			.map((message) => ({
				path,
				line,
				rule: 'message-not-in-sources',
				message: `"${message}" is in none of the page's sources. Quote the product's text; write a value that varies in *emphasis* or as "${PLACEHOLDER}".`,
				severity: Severity.ERROR,
			}))
	);
}
