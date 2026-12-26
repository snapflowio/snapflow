/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { readFileSync } from 'node:fs';
import { parse } from 'yaml';

const FRONTMATTER_DELIMITER = '---';
const FENCE = /^\s*(`{3,}|~{3,})/;
const MODULE_STATEMENT = /^(?:import|export)\s/;
const INLINE_CODE = /`[^`\n]*`/g;

export interface PageText {
	readonly path: string;
	readonly lines: readonly string[];
	readonly frontmatterSource: string | undefined;
	readonly bodyStart: number;
}

export interface TextLine {
	readonly line: number;
	readonly text: string;
}

export function readPageText(path: string): PageText {
	const lines = readFileSync(path, 'utf8').split('\n');
	const closing =
		lines[0]?.trim() === FRONTMATTER_DELIMITER
			? lines.findIndex(
					(line, index) => index > 0 && line.trim() === FRONTMATTER_DELIMITER
				)
			: -1;
	if (closing === -1) {
		return { path, lines, frontmatterSource: undefined, bodyStart: 0 };
	}
	return {
		path,
		lines,
		frontmatterSource: lines.slice(1, closing).join('\n'),
		bodyStart: closing + 1,
	};
}

export function parseFrontmatter(page: PageText): Record<string, unknown> {
	if (page.frontmatterSource === undefined) return {};
	const data: unknown = parse(page.frontmatterSource);
	return typeof data === 'object' && data !== null && !Array.isArray(data)
		? Object.fromEntries(Object.entries(data))
		: {};
}

function blankInlineCode(text: string): string {
	return text.replace(INLINE_CODE, (match) => ' '.repeat(match.length));
}

export function proseLines(page: PageText): TextLine[] {
	const prose: TextLine[] = [];
	let openFence: string | undefined;
	for (const [index, text] of page.lines.entries()) {
		if (index < page.bodyStart) continue;
		const fence = FENCE.exec(text)?.[1];
		if (openFence !== undefined) {
			if (fence?.startsWith(openFence)) openFence = undefined;
			continue;
		}
		if (fence !== undefined) {
			openFence = fence;
			continue;
		}
		if (MODULE_STATEMENT.test(text)) continue;
		prose.push({ line: index + 1, text: blankInlineCode(text) });
	}
	return prose;
}
