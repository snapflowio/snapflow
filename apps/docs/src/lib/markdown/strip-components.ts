/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type BodyLine, bodyLines, isBlank, LINE_BREAK } from './body-lines';
import {
	isClosingTag,
	openingTag,
	requiredAttribute,
	selfClosingTag,
	type TagAttributes,
} from './component-tags';

const ASIDE = 'Aside';
const TAB_ITEM = 'TabItem';
const LINK_CARD = 'LinkCard';
const UNWRAPPED_COMPONENTS = ['Steps', 'CardGrid', 'Tabs'] as const;
const QUOTE_PREFIX = '>';
const SINGLE_LINE_ASIDE = /^\s*<Aside(\s[^>]*)?>(.*)<\/Aside>\s*$/;
const DEFAULT_ASIDE_LABEL = 'Note';
const ASIDE_LABELS: ReadonlyMap<string, string> = new Map([
	['note', 'Note'],
	['tip', 'Tip'],
	['caution', 'Caution'],
	['danger', 'Danger'],
]);

function asideLabel(tag: TagAttributes): string {
	const label = (tag.type && ASIDE_LABELS.get(tag.type)) ?? DEFAULT_ASIDE_LABEL;
	return tag.title ? `${label}: ${tag.title}` : `${label}:`;
}

function quoted(text: string): string {
	return text === '' ? QUOTE_PREFIX : `${QUOTE_PREFIX} ${text}`;
}

function isUnwrapped(text: string): boolean {
	return UNWRAPPED_COMPONENTS.some(
		(name) => openingTag(text, name) !== undefined || isClosingTag(text, name)
	);
}

function linkCard(tag: TagAttributes): string {
	const title = requiredAttribute(tag, 'title', LINK_CARD);
	const link = `- [${title}](${requiredAttribute(tag, 'href', LINK_CARD)})`;
	return tag.description ? `${link}: ${tag.description}` : link;
}

function asideOpening(tag: TagAttributes): string[] {
	const heading = quoted(asideLabel(tag));
	return tag.title ? [heading, QUOTE_PREFIX] : [heading];
}

function plainLine(text: string): string[] {
	const singleLineAside = SINGLE_LINE_ASIDE.exec(text);
	if (singleLineAside) {
		const tag = openingTag(`<${ASIDE}${singleLineAside[1] ?? ''}>`, ASIDE);
		return [quoted(`${asideLabel(tag ?? {})} ${singleLineAside[2]?.trim()}`)];
	}
	if (isUnwrapped(text) || isClosingTag(text, TAB_ITEM)) return [];
	const tabItem = openingTag(text, TAB_ITEM);
	if (tabItem) return [`${requiredAttribute(tabItem, 'label', TAB_ITEM)}:`];
	const card = selfClosingTag(text, LINK_CARD);
	return card ? [linkCard(card)] : [text];
}

function asideLine(line: BodyLine): string {
	if (line.fenced) return quoted(line.text);
	return isBlank(line) ? QUOTE_PREFIX : quoted(line.text.trimStart());
}

export function stripComponents(body: string): string {
	let inAside = false;
	return bodyLines(body)
		.flatMap((line) => {
			if (inAside) {
				if (!line.fenced && isClosingTag(line.text, ASIDE)) {
					inAside = false;
					return [];
				}
				return [asideLine(line)];
			}
			if (line.fenced) return [line.text];
			const aside = openingTag(line.text, ASIDE);
			if (aside) {
				inAside = true;
				return asideOpening(aside);
			}
			return plainLine(line.text);
		})
		.join(LINE_BREAK);
}
