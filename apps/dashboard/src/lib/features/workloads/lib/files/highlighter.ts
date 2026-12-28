/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Element, ElementContent, Root, RootContent } from 'hast';
import type { HighlighterCore } from 'shiki/core';
import {
	type BundledLanguage,
	bundledLanguages,
	bundledLanguagesInfo,
} from 'shiki/langs';

const THEME = 'one-dark-pro';
const LINE_BREAK = /\r\n?/g;
const NEWLINE = '\n';
const PATH_SEPARATOR = '/';
const EXTENSION_SEPARATOR = '.';

const PLAIN_TEXT_LANGUAGE = 'text';

const LANGUAGE_IDS: ReadonlyMap<string, string> = new Map(
	bundledLanguagesInfo.flatMap((info) =>
		[info.id, ...(info.aliases ?? [])].map((name) => [name, info.id] as const)
	)
);

const UNALIASED_LANGUAGES: ReadonlyMap<string, string> = new Map(
	Object.entries({
		cc: 'cpp',
		conf: 'nginx',
		cxx: 'cpp',
		h: 'c',
		hpp: 'cpp',
		hxx: 'cpp',
		htm: 'html',
		markup: 'html',
		svg: 'xml',
	} satisfies Record<string, BundledLanguage>)
);

export interface HighlightedCode {
	foreground: string | undefined;
	lines: ElementContent[][];
}

let highlighter: Promise<HighlighterCore> | undefined;

function loadHighlighter(): Promise<HighlighterCore> {
	highlighter ??= Promise.all([
		import('shiki/core'),
		import('shiki/engine/javascript'),
	])
		.then(([{ createHighlighterCore }, { createJavaScriptRegexEngine }]) =>
			createHighlighterCore({
				themes: [import('@shikijs/themes/one-dark-pro')],
				langs: [],
				engine: createJavaScriptRegexEngine(),
			})
		)
		.catch((error: unknown) => {
			highlighter = undefined;
			throw error;
		});
	return highlighter;
}

function isBundledLanguage(name: string): name is BundledLanguage {
	return Object.hasOwn(bundledLanguages, name);
}

function languageId(name: string): BundledLanguage | undefined {
	const key = name.toLowerCase();
	const id = LANGUAGE_IDS.get(key) ?? UNALIASED_LANGUAGES.get(key);
	return id !== undefined && isBundledLanguage(id) ? id : undefined;
}

function normalizeLineBreaks(code: string): string {
	return code.replace(LINE_BREAK, NEWLINE);
}

function childElements(node: Root | Element): Element[] {
	const children: readonly RootContent[] = node.children;
	return children.filter((child): child is Element => child.type === 'element');
}

export function plainCode(code: string): HighlightedCode {
	return {
		foreground: undefined,
		lines: normalizeLineBreaks(code)
			.split(NEWLINE)
			.map((line) => (line ? [{ type: 'text', value: line }] : [])),
	};
}

async function shikiCode(
	code: string,
	language: string
): Promise<HighlightedCode> {
	const lang = languageId(language) ?? PLAIN_TEXT_LANGUAGE;
	const instance = await loadHighlighter();
	if (
		lang !== PLAIN_TEXT_LANGUAGE &&
		!instance.getLoadedLanguages().includes(lang)
	) {
		await instance.loadLanguage(bundledLanguages[lang]);
	}
	const root = instance.codeToHast(normalizeLineBreaks(code), {
		lang,
		theme: THEME,
	});
	return {
		foreground: instance.getTheme(THEME).fg,
		lines: childElements(root)
			.flatMap(childElements)
			.flatMap(childElements)
			.map((line) => line.children),
	};
}

export function highlightCode(
	code: string,
	language: string
): Promise<HighlightedCode> {
	return shikiCode(code, language).catch(() => plainCode(code));
}

export function getCodeLanguage(path: string): string | null {
	const filename = path.split(PATH_SEPARATOR).at(-1) ?? '';
	const extension = filename.includes(EXTENSION_SEPARATOR)
		? filename.split(EXTENSION_SEPARATOR).at(-1)
		: filename;
	return (extension && languageId(extension)) ?? null;
}
