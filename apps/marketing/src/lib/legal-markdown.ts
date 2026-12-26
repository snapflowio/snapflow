/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { toHtml } from 'hast-util-to-html';
import type { Root } from 'mdast';
import remarkGfm from 'remark-gfm';
import remarkParse from 'remark-parse';
import remarkRehype from 'remark-rehype';
import { unified } from 'unified';

const HEADING_ID_PATTERN = /\s*\{#([\w-]+)\}\s*$/;

function remarkHeadingIds() {
	return (tree: Root): void => {
		for (const node of tree.children) {
			if (node.type !== 'heading') continue;
			const last = node.children.at(-1);
			if (last?.type !== 'text') continue;
			const match = HEADING_ID_PATTERN.exec(last.value);
			if (!match) continue;
			last.value = last.value.slice(0, match.index);
			node.data = { ...node.data, hProperties: { id: match[1] } };
		}
	};
}

const processor = unified()
	.use(remarkParse)
	.use(remarkGfm)
	.use(remarkHeadingIds)
	.use(remarkRehype);

type HtmlRoot = ReturnType<typeof processor.runSync>;
type HtmlNode = HtmlRoot['children'][number];
type HtmlElement = Extract<HtmlNode, { type: 'element' }>;

const WHITESPACE_PATTERN = /\s/;
const TABLE_CELL_TAGS = new Set(['th', 'td']);

function isElement(node: HtmlNode): node is HtmlElement {
	return node.type === 'element';
}

function textOf(node: HtmlNode): string {
	if (node.type === 'text') return node.value;
	return 'children' in node ? node.children.map(textOf).join('') : '';
}

function markUnbreakableCells(node: HtmlNode): void {
	if (!isElement(node)) return;
	if (TABLE_CELL_TAGS.has(node.tagName)) {
		const text = textOf(node).trim();
		if (text !== '' && !WHITESPACE_PATTERN.test(text)) {
			node.properties.dataNowrap = true;
		}
		return;
	}
	node.children.forEach(markUnbreakableCells);
}

const SCROLLABLE_TABLE_LABEL = 'Table, scrolls sideways';

function scrollableTables(tree: HtmlRoot): void {
	tree.children = tree.children.map((node) => {
		if (!isElement(node) || node.tagName !== 'table') return node;
		markUnbreakableCells(node);
		return {
			type: 'element',
			tagName: 'div',
			properties: {
				dataTableScroll: true,
				tabIndex: 0,
				role: 'group',
				ariaLabel: SCROLLABLE_TABLE_LABEL,
			},
			children: [node],
		};
	});
}

export function renderLegalMarkdown(markdown: string): string {
	const tree = processor.runSync(processor.parse(markdown));
	scrollableTables(tree);
	return toHtml(tree);
}
