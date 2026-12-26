/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	SANCTIONS_NAME_MATCH,
	SANCTIONS_NAME_TOKEN_SEPARATOR,
} from '../../constants/sanctions.constants';
import { maximumEdits } from './name-match.util';

export interface NameCandidatePattern {
	readonly group: number;
	readonly part: number;
	readonly needed: number;
	readonly value: string;
}

const WHOLE_NAME_PARTS = 1;

function pieces(text: string, count: number): string[] | null {
	const letters = Array.from(text);
	if (letters.length < count) return null;
	const shortest = Math.floor(letters.length / count);
	const longer = letters.length % count;
	const cut: string[] = [];
	let start = 0;
	for (let index = 0; index < count; index += 1) {
		const length = shortest + ((index + count - 1) % count < longer ? 1 : 0);
		cut.push(letters.slice(start, start + length).join(''));
		start += length;
	}
	return cut;
}

function patternsWithin(text: string, edits: number): string[] {
	const { SEARCH_WILDCARD } = SANCTIONS_NAME_MATCH;
	const cut = pieces(text, edits + 1);
	if (!cut) return [SEARCH_WILDCARD];
	return cut.map((piece, index) =>
		[
			SEARCH_WILDCARD,
			index === 0 ? SANCTIONS_NAME_TOKEN_SEPARATOR : '',
			piece,
			index === cut.length - 1 ? SANCTIONS_NAME_TOKEN_SEPARATOR : '',
			SEARCH_WILDCARD,
		].join('')
	);
}

function tokenEdits(token: string): number {
	return token.length < SANCTIONS_NAME_MATCH.NEAR_TOKEN_MINIMUM_LENGTH
		? 0
		: maximumEdits(token.length, SANCTIONS_NAME_MATCH.NEAR_TOKEN_MINIMUM_SCORE);
}

export function nameCandidatePatterns(
	nameKeys: readonly string[],
	reviewScore: number
): NameCandidatePattern[] {
	return nameKeys.flatMap((key, index) => {
		const whole = patternsWithin(
			key,
			maximumEdits(key.length, reviewScore)
		).map((value) => ({
			group: index * 2,
			part: 0,
			needed: WHOLE_NAME_PARTS,
			value,
		}));
		const tokens = key.split(SANCTIONS_NAME_TOKEN_SEPARATOR);
		if (tokens.length < SANCTIONS_NAME_MATCH.MINIMUM_SHARED_TOKENS) {
			return whole;
		}
		const shared = tokens.flatMap((token, part) =>
			patternsWithin(token, tokenEdits(token)).map((value) => ({
				group: index * 2 + 1,
				part,
				needed: SANCTIONS_NAME_MATCH.MINIMUM_SHARED_TOKENS,
				value,
			}))
		);
		return [...whole, ...shared];
	});
}
