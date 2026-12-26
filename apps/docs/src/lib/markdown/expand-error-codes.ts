/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ErrorTableKind, errorCodeRows, errorStatusRows } from '../error-codes';
import { expandUnfencedLines, LINE_BREAK } from './body-lines';
import { requiredAttribute, selfClosingTag } from './component-tags';

const COMPONENT = 'ErrorCodes';
const CELL_SEPARATOR = ' | ';
const CELL_SPECIAL_CHARACTERS = /[\\|]/g;
const ESCAPED_CHARACTER = '\\$&';
const HEADER_RULE = '---';
const STATUS_HEADERS = ['HTTP status', 'Error class', 'Next step'] as const;
const CODE_HEADERS = ['Code', 'Next step'] as const;
const TABLE_KINDS: ReadonlySet<string> = new Set(Object.values(ErrorTableKind));

function cell(text: string | number | undefined): string {
	return String(text ?? '').replace(CELL_SPECIAL_CHARACTERS, ESCAPED_CHARACTER);
}

function code(text: string): string {
	return `\`${text}\``;
}

function row(cells: readonly string[]): string {
	return `| ${cells.join(CELL_SEPARATOR)} |`;
}

function table(
	headers: readonly string[],
	rows: readonly (readonly string[])[]
): string {
	return [
		row(headers),
		row(headers.map(() => HEADER_RULE)),
		...rows.map(row),
	].join(LINE_BREAK);
}

function isTableKind(kind: string): kind is ErrorTableKind {
	return TABLE_KINDS.has(kind);
}

function tableKind(kind: string): ErrorTableKind {
	if (!isTableKind(kind)) {
		throw new Error(`<${COMPONENT}> has an unknown kind "${kind}"`);
	}
	return kind;
}

function errorTable(kind: ErrorTableKind): string {
	if (kind === ErrorTableKind.STATUS) {
		return table(
			STATUS_HEADERS,
			errorStatusRows().map(({ status, errorClass, nextStep }) => [
				cell(status),
				code(errorClass),
				cell(nextStep),
			])
		);
	}
	return table(
		CODE_HEADERS,
		errorCodeRows(kind).map(({ code: errorCode, nextStep }) => [
			code(errorCode),
			cell(nextStep),
		])
	);
}

export function expandErrorCodes(body: string): string {
	return expandUnfencedLines(body, (text) => {
		const tag = selfClosingTag(text, COMPONENT);
		return tag
			? errorTable(tableKind(requiredAttribute(tag, 'kind', COMPONENT)))
			: undefined;
	});
}
