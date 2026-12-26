/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { TextLine } from './page-text';

const TABLE_ROW = /^\s*\|/;
const SEPARATOR_ROW = /^\s*\|[\s:|-]+$/;
const CELL_SEPARATOR = /(?<!\\)\|/;
const FIRST_CELL_INDEX = 1;

function firstCell(row: string): string {
	return row.split(CELL_SEPARATOR)[FIRST_CELL_INDEX]?.trim() ?? '';
}

export function firstColumnCells(
	prose: readonly TextLine[],
	rawLines: readonly string[],
	header: string
): TextLine[] {
	const cells: TextLine[] = [];
	let inTable = false;
	let matches = false;
	for (const { line, text } of prose) {
		if (!TABLE_ROW.test(text)) {
			inTable = false;
		} else if (!inTable) {
			inTable = true;
			matches = firstCell(text) === header;
		} else if (matches && !SEPARATOR_ROW.test(text)) {
			cells.push({ line, text: firstCell(rawLines[line - 1] ?? '') });
		}
	}
	return cells;
}
