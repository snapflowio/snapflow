/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';
import type {
	SanctionsCaseSource,
	SanctionsClearedMatch,
	ScreenedSubject,
} from '../../types/sanctions.types';
import { normalizedNames } from './name-normalize.util';
import { strengthCovers } from './sanctions-strength.util';

const SUBJECT_HASH_ALGORITHM = 'sha256';

export type DecidedSubject = Pick<ScreenedSubject, 'names' | 'address'>;

export function subjectIdentityHash({
	names,
	address,
}: DecidedSubject): string {
	return createHash(SUBJECT_HASH_ALGORITHM)
		.update(
			JSON.stringify([
				normalizedNames(names).toSorted(),
				address?.toLowerCase() ?? null,
			])
		)
		.digest('hex');
}

function sameMatch(
	decided: SanctionsClearedMatch,
	match: SanctionsCaseSource,
	subjectHash: string
): boolean {
	return (
		decided.subjectHash === subjectHash &&
		decided.source === match.source &&
		decided.entryId === match.entryId &&
		decided.contentHash === match.contentHash
	);
}

export function undecidedMatches<Match extends SanctionsCaseSource>(
	matches: readonly Match[],
	decided: readonly SanctionsClearedMatch[],
	subject: DecidedSubject
): Match[] {
	if (decided.length === 0) return [...matches];
	const subjectHash = subjectIdentityHash(subject);
	return matches.filter(
		(match) =>
			!decided.some(
				(known) =>
					sameMatch(known, match, subjectHash) &&
					strengthCovers(known.strength, match.strength)
			)
	);
}

export function withDecidedMatches(
	decided: readonly SanctionsClearedMatch[],
	sources: readonly SanctionsCaseSource[],
	subject: DecidedSubject
): SanctionsClearedMatch[] {
	const subjectHash = subjectIdentityHash(subject);
	const superseded = (known: SanctionsClearedMatch): boolean =>
		sources.some(
			(source) =>
				sameMatch(known, source, subjectHash) &&
				!strengthCovers(known.strength, source.strength)
		);
	const added = undecidedMatches(sources, decided, subject).map(
		({ source, entryId, contentHash, strength }) => ({
			source,
			entryId,
			contentHash,
			strength,
			subjectHash,
		})
	);
	return [...decided.filter((known) => !superseded(known)), ...added];
}
