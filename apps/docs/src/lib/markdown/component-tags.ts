/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

const ATTRIBUTE = /([A-Za-z][\w-]*)="([^"]*)"/g;

export type TagAttributes = Readonly<Record<string, string>>;

function attributes(source: string): TagAttributes {
	return Object.fromEntries(
		[...source.matchAll(ATTRIBUTE)].map(([, name, value]) => [name, value])
	);
}

export function selfClosingTag(
	line: string,
	name: string
): TagAttributes | undefined {
	const match = new RegExp(`^\\s*<${name}(\\s[^>]*)?/>\\s*$`).exec(line);
	return match ? attributes(match[1] ?? '') : undefined;
}

export function openingTag(
	line: string,
	name: string
): TagAttributes | undefined {
	const match = new RegExp(`^\\s*<${name}(\\s[^>]*)?>\\s*$`).exec(line);
	return match && !match[0].trimEnd().endsWith('/>')
		? attributes(match[1] ?? '')
		: undefined;
}

export function isClosingTag(line: string, name: string): boolean {
	return line.trim() === `</${name}>`;
}

export function requiredAttribute(
	tag: TagAttributes,
	name: string,
	component: string
): string {
	const value = tag[name];
	if (value === undefined) {
		throw new Error(`<${component}> needs a string literal ${name} attribute`);
	}
	return value;
}
