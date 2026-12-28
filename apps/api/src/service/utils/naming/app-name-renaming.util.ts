/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { buildAppName, stripAppNameSuffix } from './app-name.util';

const NAME_BOUNDARY = '(?<![a-zA-Z0-9._-])';

export type TextRenaming = <Value>(value: Value) => Value;

export function newAppNames(appNames: readonly string[]): Map<string, string> {
	return new Map(
		appNames.map((appName) => [
			appName,
			buildAppName(stripAppNameSuffix(appName)),
		])
	);
}

export function textRenaming(names: ReadonlyMap<string, string>): TextRenaming {
	if (names.size === 0) return (value) => value;
	const oldNames = [...names.keys()]
		.sort((left, right) => right.length - left.length)
		.map(RegExp.escape);
	const pattern = new RegExp(`${NAME_BOUNDARY}(?:${oldNames.join('|')})`, 'g');
	return (value) =>
		JSON.parse(JSON.stringify(value), (_key, member: unknown) =>
			typeof member === 'string'
				? member.replace(pattern, (name) => names.get(name) ?? name)
				: member
		);
}
