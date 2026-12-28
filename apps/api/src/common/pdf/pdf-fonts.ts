/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { fileURLToPath } from 'node:url';
import { Font } from '@react-pdf/renderer';

export const PDF_FONT_FAMILY = 'Noto Sans';
export const PDF_MONO_FONT_FAMILY = 'Noto Sans Mono';
const PDF_REGULAR_WEIGHT = 400;
export const PDF_BOLD_WEIGHT = 700;

const FONT_FILE = {
	REGULAR: new URL('./fonts/NotoSans-Regular.ttf', import.meta.url),
	BOLD: new URL('./fonts/NotoSans-Bold.ttf', import.meta.url),
	MONO: new URL('./fonts/NotoSansMono-Regular.ttf', import.meta.url),
} as const;

const SCRIPT_FONTS = [
	{
		family: 'Noto Sans SC',
		characters:
			/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Bopomofo}\u3000-\u30ff\uff00-\uffef]/u,
		source: new URL(
			'@expo-google-fonts/noto-sans-sc/400Regular/NotoSansSC_400Regular.ttf',
			import.meta.url
		),
	},
	{
		family: 'Noto Sans KR',
		characters: /\p{sc=Hangul}/u,
		source: new URL(
			'@expo-google-fonts/noto-sans-kr/400Regular/NotoSansKR_400Regular.ttf',
			import.meta.url
		),
	},
	{
		family: 'IBM Plex Sans Arabic',
		characters: /\p{sc=Arabic}/u,
		source: new URL(
			'@expo-google-fonts/ibm-plex-sans-arabic/400Regular/IBMPlexSansArabic_400Regular.ttf',
			import.meta.url
		),
	},
	{
		family: 'Noto Sans Hebrew',
		characters: /\p{sc=Hebrew}/u,
		source: new URL(
			'@expo-google-fonts/noto-sans-hebrew/400Regular/NotoSansHebrew_400Regular.ttf',
			import.meta.url
		),
	},
	{
		family: 'Noto Sans Thai',
		characters: /\p{sc=Thai}/u,
		source: new URL(
			'@expo-google-fonts/noto-sans-thai/400Regular/NotoSansThai_400Regular.ttf',
			import.meta.url
		),
	},
	{
		family: 'Noto Sans Devanagari',
		characters: /\p{sc=Devanagari}/u,
		source: new URL(
			'@expo-google-fonts/noto-sans-devanagari/400Regular/NotoSansDevanagari_400Regular.ttf',
			import.meta.url
		),
	},
] as const;

const OUTSIDE_LATIN_FONT =
	/[^\p{sc=Common}\p{sc=Inherited}\p{sc=Latin}\p{sc=Greek}\p{sc=Cyrillic}]|\p{Emoji_Presentation}/gu;
const REPLACEMENT_CHARACTER = '\ufffd';
const UNSPACED_SCRIPT =
	/[\p{sc=Han}\p{sc=Hiragana}\p{sc=Katakana}\p{sc=Bopomofo}]/u;

Font.register({
	family: PDF_FONT_FAMILY,
	fonts: [
		{ src: fileURLToPath(FONT_FILE.REGULAR), fontWeight: PDF_REGULAR_WEIGHT },
		{ src: fileURLToPath(FONT_FILE.BOLD), fontWeight: PDF_BOLD_WEIGHT },
	],
});
Font.register({
	family: PDF_MONO_FONT_FAMILY,
	src: fileURLToPath(FONT_FILE.MONO),
});
for (const { family, source } of SCRIPT_FONTS) {
	Font.register({ family, src: fileURLToPath(source) });
}
Font.registerHyphenationCallback((word, splitWord) =>
	UNSPACED_SCRIPT.test(word) ? splitWord(word) : [word]
);

export function pdfFontFamilies(text: string): string[] {
	return [
		PDF_FONT_FAMILY,
		...SCRIPT_FONTS.filter(({ characters }) => characters.test(text)).map(
			({ family }) => family
		),
	];
}

export function printablePdfText(text: string): string {
	return text.replace(OUTSIDE_LATIN_FONT, (character) =>
		SCRIPT_FONTS.some(({ characters }) => characters.test(character))
			? character
			: REPLACEMENT_CHARACTER
	);
}
