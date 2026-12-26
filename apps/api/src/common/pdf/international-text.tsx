/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type StyleSheet, Text } from '@react-pdf/renderer';
import { pdfFontFamilies, printablePdfText } from './pdf-fonts';

const RIGHT_TO_LEFT = /^\P{L}*[\p{sc=Arabic}\p{sc=Hebrew}]/u;

export function InternationalText({
	text,
	style = {},
}: {
	text: string;
	style?: ReturnType<typeof StyleSheet.create>[string];
}) {
	return (
		<Text
			style={{
				...style,
				fontFamily: pdfFontFamilies(text),
				direction: RIGHT_TO_LEFT.test(text) ? 'rtl' : 'ltr',
				textAlign: 'left',
			}}
		>
			{printablePdfText(text)}
		</Text>
	);
}
