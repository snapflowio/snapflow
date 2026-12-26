/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { formatPublicValue, isPublicValueName } from '../format';
import { expandUnfencedLines } from './body-lines';

const COMPONENT = 'Value';
const VALUE_TAG = new RegExp(`<${COMPONENT}\\s+name="([^"]*)"\\s*/>`, 'g');
const INLINE_CODE = /(`+)[\s\S]*?\1/g;

function formattedValue(name: string): string {
	if (!isPublicValueName(name)) {
		throw new Error(`<${COMPONENT}> has an unknown name "${name}"`);
	}
	return formatPublicValue(name);
}

function expandOutsideCode(text: string): string {
	return text.replace(VALUE_TAG, (_tag, name: string) => formattedValue(name));
}

function expandLine(text: string): string | undefined {
	if (!text.includes(`<${COMPONENT}`)) return undefined;
	let expanded = '';
	let start = 0;
	for (const match of text.matchAll(INLINE_CODE)) {
		expanded += expandOutsideCode(text.slice(start, match.index)) + match[0];
		start = match.index + match[0].length;
	}
	return expanded + expandOutsideCode(text.slice(start));
}

export function expandValues(body: string): string {
	return expandUnfencedLines(body, expandLine);
}
