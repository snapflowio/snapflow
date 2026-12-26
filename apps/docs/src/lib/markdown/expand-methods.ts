/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	isPageMethodId,
	PAGE_METHOD_ORDER,
	type PageMethodId,
} from '../../config/page-methods';
import { type BodyLine, bodyLines, LINE_BREAK } from './body-lines';
import { isClosingTag, openingTag, requiredAttribute } from './component-tags';

const GROUP = 'Methods';
const METHOD = 'Method';
const SLOT_ATTRIBUTE = 'slot';

interface MethodGroup {
	readonly blocks: Map<PageMethodId, string[]>;
	current: PageMethodId | undefined;
}

function methodId(text: string): PageMethodId | undefined {
	const tag = openingTag(text, METHOD);
	if (!tag) return undefined;
	const id = requiredAttribute(tag, SLOT_ATTRIBUTE, METHOD);
	if (!isPageMethodId(id)) {
		throw new Error(`<${METHOD}> has an unknown ${SLOT_ATTRIBUTE} "${id}"`);
	}
	return id;
}

function groupMarkdown({ blocks }: MethodGroup): string[] {
	return PAGE_METHOD_ORDER.flatMap(({ id, label }) => {
		const lines = blocks.get(id);
		return lines ? [`${label}:`, '', ...lines, ''] : [];
	});
}

function groupLine(group: MethodGroup, line: BodyLine): void {
	if (!line.fenced) {
		const id = methodId(line.text);
		if (id) {
			group.current = id;
			group.blocks.set(id, []);
			return;
		}
		if (isClosingTag(line.text, METHOD)) {
			group.current = undefined;
			return;
		}
	}
	if (group.current) group.blocks.get(group.current)?.push(line.text);
}

export function expandMethods(body: string): string {
	if (!body.includes(`<${GROUP}`)) return body;
	const output: string[] = [];
	let group: MethodGroup | undefined;
	for (const line of bodyLines(body)) {
		if (group === undefined) {
			if (!line.fenced && openingTag(line.text, GROUP)) {
				group = { blocks: new Map(), current: undefined };
			} else {
				output.push(line.text);
			}
		} else if (!line.fenced && isClosingTag(line.text, GROUP)) {
			output.push(...groupMarkdown(group));
			group = undefined;
		} else {
			groupLine(group, line);
		}
	}
	return output.join(LINE_BREAK);
}
