/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SANCTIONS_NAME_MATCH } from '../../constants/sanctions.constants';
import type { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import { SanctionsCaseStrength } from '../../enums/sanctions/sanctions-case-strength.enum';
import { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import type { SanctionsMatchStrength } from '../../types/sanctions.types';

export interface NameScores {
	readonly review: number;
	readonly strong: number;
}

export interface ScreenedIdentity {
	readonly nameKeys: readonly string[];
	readonly countries: readonly string[];
}

export type MatchedParty = Pick<
	SanctionedParty,
	'source' | 'nameKeys' | 'nationalities' | 'countries'
>;

const SEPARATOR = ' ';

function editDistance(left: string, right: string): number {
	let previous = Array.from({ length: right.length + 1 }, (_, index) => index);
	for (let row = 1; row <= left.length; row += 1) {
		const current = [row];
		for (let column = 1; column <= right.length; column += 1) {
			const substitution =
				previous[column - 1] + (left[row - 1] === right[column - 1] ? 0 : 1);
			current.push(
				Math.min(previous[column] + 1, current[column - 1] + 1, substitution)
			);
		}
		previous = current;
	}
	return previous[right.length];
}

function scoreOf(edits: number, left: string, right: string): number {
	const longest = Math.max(left.length, right.length);
	if (longest === 0) return 0;
	return Math.round(SANCTIONS_NAME_MATCH.MAXIMUM_SCORE * (1 - edits / longest));
}

export function maximumEdits(length: number, minimumScore: number): number {
	const { MAXIMUM_SCORE, SCORE_ROUNDING } = SANCTIONS_NAME_MATCH;
	return Math.floor(
		(length * (MAXIMUM_SCORE + SCORE_ROUNDING - minimumScore)) /
			(minimumScore - SCORE_ROUNDING)
	);
}

function similarity(left: string, right: string): number {
	return scoreOf(editDistance(left, right), left, right);
}

function sortedText(tokens: Iterable<string>): string {
	return [...tokens].sort().join(SEPARATOR);
}

function joined(...parts: string[]): string {
	return parts.filter(Boolean).join(SEPARATOR);
}

function tokensOf(name: string): Set<string> {
	return new Set(name.split(SEPARATOR).filter(Boolean));
}

interface TokenPair {
	readonly subject: string;
	readonly listed: string;
	readonly edits: number;
	readonly score: number;
}

function nearPair(subject: string, listed: string): TokenPair[] {
	if (
		Math.min(subject.length, listed.length) <
		SANCTIONS_NAME_MATCH.NEAR_TOKEN_MINIMUM_LENGTH
	) {
		return [];
	}
	const edits = editDistance(subject, listed);
	const score = scoreOf(edits, subject, listed);
	return score >= SANCTIONS_NAME_MATCH.NEAR_TOKEN_MINIMUM_SCORE
		? [{ subject, listed, edits, score }]
		: [];
}

function pairedTokens(
	subjectTokens: ReadonlySet<string>,
	listedTokens: ReadonlySet<string>
): TokenPair[] {
	const equal = [...subjectTokens].filter((token) => listedTokens.has(token));
	const pairs: TokenPair[] = equal.map((token) => ({
		subject: token,
		listed: token,
		edits: 0,
		score: SANCTIONS_NAME_MATCH.MAXIMUM_SCORE,
	}));
	const freeSubject = new Set(
		[...subjectTokens].filter((token) => !listedTokens.has(token))
	);
	const freeListed = new Set(
		[...listedTokens].filter((token) => !subjectTokens.has(token))
	);
	const near = [...freeSubject]
		.flatMap((subject) =>
			[...freeListed].flatMap((listed) => nearPair(subject, listed))
		)
		.sort(
			(left, right) =>
				right.score - left.score ||
				left.subject.localeCompare(right.subject) ||
				left.listed.localeCompare(right.listed)
		);
	for (const pair of near) {
		if (!freeSubject.has(pair.subject) || !freeListed.has(pair.listed)) {
			continue;
		}
		freeSubject.delete(pair.subject);
		freeListed.delete(pair.listed);
		pairs.push(pair);
	}
	return pairs;
}

export function tokenSetScore(subject: string, listed: string): number {
	const subjectTokens = tokensOf(subject);
	const listedTokens = tokensOf(listed);
	const whole = similarity(sortedText(subjectTokens), sortedText(listedTokens));
	const pairs = pairedTokens(subjectTokens, listedTokens);
	if (pairs.length < SANCTIONS_NAME_MATCH.MINIMUM_SHARED_TOKENS) return whole;
	const pairedSubject = new Set(pairs.map((pair) => pair.subject));
	const pairedListed = new Set(pairs.map((pair) => pair.listed));
	const common = sortedText(pairedListed);
	const subjectWhole = joined(
		common,
		sortedText([...subjectTokens].filter((token) => !pairedSubject.has(token)))
	);
	const listedWhole = joined(
		common,
		sortedText([...listedTokens].filter((token) => !pairedListed.has(token)))
	);
	const edits = pairs.reduce((total, pair) => total + pair.edits, 0);
	const agreement = 1 - edits / common.length;
	const partial = Math.max(
		similarity(common, subjectWhole),
		similarity(common, listedWhole),
		similarity(subjectWhole, listedWhole)
	);
	return Math.max(whole, Math.round(partial * agreement));
}

export function bestNameScore(
	subjectKeys: readonly string[],
	partyKeys: readonly string[]
): number {
	let best = 0;
	for (const subject of subjectKeys) {
		for (const party of partyKeys) {
			best = Math.max(best, tokenSetScore(subject, party));
		}
	}
	return best;
}

export function sharesSecondaryIdentifier(
	identity: ScreenedIdentity,
	party: MatchedParty
): boolean {
	const partyCountries = new Set([...party.nationalities, ...party.countries]);
	return identity.countries.some((country) => partyCountries.has(country));
}

function reviewOnly(source: SanctionsListSource): boolean {
	return source === SanctionsListSource.OFAC_CONSOLIDATED;
}

export function addressSanctionsMatchStrength(
	source: SanctionsListSource
): SanctionsMatchStrength {
	return reviewOnly(source)
		? SanctionsCaseStrength.POSSIBLE
		: SanctionsCaseStrength.STRONG;
}

export function nameSanctionsMatchStrength(
	score: number,
	identity: ScreenedIdentity,
	party: MatchedParty,
	scores: NameScores
): SanctionsMatchStrength | null {
	if (score < scores.review) return null;
	if (
		!reviewOnly(party.source) &&
		score >= scores.strong &&
		sharesSecondaryIdentifier(identity, party)
	) {
		return SanctionsCaseStrength.STRONG;
	}
	return SanctionsCaseStrength.POSSIBLE;
}
