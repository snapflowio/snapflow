/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OUTPUT_SNIPPET } from '../../config/code-languages';
import { snippetFiles } from '../snippets/snippet-files';
import { expandUnfencedLines, LINE_BREAK } from './body-lines';
import { requiredAttribute, selfClosingTag } from './component-tags';

const COMPONENT = 'CodeSample';
const FENCE_CHARACTER = '`';
const MINIMUM_FENCE_LENGTH = 3;
const BACKTICK_RUN = /`+/g;
const PARAGRAPH_BREAK = `${LINE_BREAK}${LINE_BREAK}`;

function fenced(code: string, highlight: string, title?: string): string {
	const longestRun = Math.max(
		0,
		...[...code.matchAll(BACKTICK_RUN)].map(([run]) => run.length)
	);
	const fence = FENCE_CHARACTER.repeat(
		Math.max(MINIMUM_FENCE_LENGTH, longestRun + 1)
	);
	const info = title ? `${highlight} title="${title}"` : highlight;
	return [`${fence}${info}`, code, fence].join(LINE_BREAK);
}

function labelled(label: string, block: string): string {
	return `${label}:${PARAGRAPH_BREAK}${block}`;
}

function codeSampleMarkdown(id: string, title: string | undefined): string {
	const { languages, shell, output } = snippetFiles(id);
	const blocks = languages.map(({ language, code, fileName }) =>
		labelled(
			language.label,
			fenced(code, language.highlight, title ?? fileName)
		)
	);
	if (shell) blocks.push(fenced(shell.code, shell.highlight, title));
	if (output) {
		blocks.push(
			labelled(
				OUTPUT_SNIPPET.title,
				fenced(output.code, OUTPUT_SNIPPET.highlight)
			)
		);
	}
	return blocks.join(PARAGRAPH_BREAK);
}

export function expandCodeSamples(body: string): string {
	return expandUnfencedLines(body, (text) => {
		const tag = selfClosingTag(text, COMPONENT);
		return tag
			? codeSampleMarkdown(requiredAttribute(tag, 'id', COMPONENT), tag.title)
			: undefined;
	});
}
