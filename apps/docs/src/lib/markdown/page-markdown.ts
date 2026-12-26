/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CollectionEntry } from 'astro:content';
import { DOCS_BASE } from '../../config/site';
import {
	type BodyLine,
	bodyLines,
	isBlank,
	joinLines,
	withoutModuleStatements,
} from './body-lines';
import { expandChangelog } from './expand-changelog';
import { expandCodeSamples } from './expand-code-samples';
import { expandErrorCodes } from './expand-error-codes';
import { expandMethods } from './expand-methods';
import { expandPartials } from './expand-partials';
import { expandValues } from './expand-values';
import { stripComponents } from './strip-components';

export const MARKDOWN_EXTENSION = '.md';
export const MARKDOWN_CONTENT_TYPE = 'text/markdown; charset=utf-8';

const INDEX_PAGE = 'index';
const MDX_EXTENSION = '.mdx';

type ComponentExpansion = (body: string) => string | Promise<string>;

const COMPONENT_EXPANSIONS: readonly ComponentExpansion[] = [
	expandPartials,
	expandMethods,
	expandCodeSamples,
	expandValues,
	expandErrorCodes,
	expandChangelog,
	stripComponents,
];

export function markdownPath(entryId: string): string {
	return `${DOCS_BASE}/${entryId || INDEX_PAGE}${MARKDOWN_EXTENSION}`;
}

function withoutSurplusBlankLines(lines: BodyLine[]): BodyLine[] {
	return lines.filter((line, index) => {
		const previous = lines[index - 1];
		return (
			line.fenced ||
			!isBlank(line) ||
			(previous !== undefined && !isBlank(previous))
		);
	});
}

async function expandedComponents(body: string): Promise<string> {
	let expanded = body;
	for (const expand of COMPONENT_EXPANSIONS) {
		expanded = await expand(expanded);
	}
	return expanded;
}

async function readableBody(body: string, isMdx: boolean): Promise<string> {
	if (!isMdx)
		return joinLines(withoutSurplusBlankLines(bodyLines(body))).trim();
	const expanded = await expandedComponents(body);
	const lines = withoutModuleStatements(bodyLines(expanded));
	return joinLines(withoutSurplusBlankLines(lines)).trim();
}

export async function pageMarkdown(
	entry: CollectionEntry<'docs'>
): Promise<string> {
	const { title, description } = entry.data;
	const body = await readableBody(
		entry.body ?? '',
		entry.filePath?.endsWith(MDX_EXTENSION) ?? false
	);
	return [`# ${title}`, description, body]
		.filter((part): part is string => Boolean(part))
		.join('\n\n')
		.concat('\n');
}
