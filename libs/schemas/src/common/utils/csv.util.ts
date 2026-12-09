/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

const QUOTE = '"';
const ESCAPED_QUOTE = '""';
const FIELD_SEPARATOR = ',';
const RECORD_SEPARATOR = '\r\n';
const BYTE_ORDER_MARK = '﻿';
const FORMULA_PREFIX = "'";
const FORMULA_TRIGGER = /^[=+\-@\t\r]/;
const NUMBER = /^-?\d+(\.\d+)?$/;

export type CsvRow<Column extends string = string> = Readonly<
	Record<Column, string>
>;

export interface CsvOptions<Column extends string = string> {
	byteOrderMark?: boolean;
	columns?: readonly Column[];
}

export function csvField(value: string): string {
	const inert =
		FORMULA_TRIGGER.test(value) && !NUMBER.test(value)
			? `${FORMULA_PREFIX}${value}`
			: value;
	return `${QUOTE}${inert.replaceAll(QUOTE, ESCAPED_QUOTE)}${QUOTE}`;
}

function csvRecord(
	row: Readonly<Record<string, string>>,
	header: readonly string[]
): string {
	return header
		.map((column) => csvField(row[column] ?? ''))
		.join(FIELD_SEPARATOR);
}

export function csvDocument<Column extends string>(
	rows: readonly CsvRow<Column>[],
	{ byteOrderMark = false, columns }: CsvOptions<Column> = {}
): string {
	const [first] = rows;
	const header: readonly string[] = columns ?? Object.keys(first ?? {});
	if (header.length === 0) return '';
	const records = [
		header.map(csvField).join(FIELD_SEPARATOR),
		...rows.map((row) => csvRecord(row, header)),
	].join(RECORD_SEPARATOR);
	return byteOrderMark ? `${BYTE_ORDER_MARK}${records}` : records;
}
