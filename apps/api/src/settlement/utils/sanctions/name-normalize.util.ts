/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SANCTIONS_LEGAL_SUFFIXES,
	SANCTIONS_NAME_TOKEN_SEPARATOR,
} from '../../constants/sanctions.constants';

const COMBINING_MARKS = /\p{M}/gu;
const NON_ALPHANUMERIC = /[^\p{L}\p{N}]+/gu;

export function nameTokens(name: string): string[] {
	const tokens = name
		.normalize('NFKD')
		.replace(COMBINING_MARKS, '')
		.toLowerCase()
		.replace(NON_ALPHANUMERIC, SANCTIONS_NAME_TOKEN_SEPARATOR)
		.split(SANCTIONS_NAME_TOKEN_SEPARATOR)
		.filter(
			(token) => token.length > 0 && !SANCTIONS_LEGAL_SUFFIXES.has(token)
		);
	return [...new Set(tokens)].sort();
}

export function normalizedName(name: string): string {
	return nameTokens(name).join(SANCTIONS_NAME_TOKEN_SEPARATOR);
}

export function normalizedNames(names: readonly string[]): string[] {
	return [
		...new Set(names.map(normalizedName).filter((key) => key.length > 0)),
	];
}
