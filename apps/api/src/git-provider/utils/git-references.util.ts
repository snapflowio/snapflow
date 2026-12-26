/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GIT_COMMIT_PATTERN } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import { GIT_REFERENCES } from '../constants/git-provider.constants';

const FLUSH_PACKET = Buffer.from('0000');
const LENGTH_DIGITS = 4;
const LENGTH_RADIX = 16;
const LENGTH_PATTERN = /^[\da-f]{4}$/i;
const REFERENCE_PATTERN =
	/^(?<commit>[\da-f]{40}|[\da-f]{64}) (?<name>[^\0\n]+)/;

export function parseReferences(advertisement: Buffer): Map<string, string> {
	if (!advertisement.subarray(-LENGTH_DIGITS).equals(FLUSH_PACKET)) {
		throw new SyntaxError('The git reference advertisement is incomplete');
	}
	const references = new Map<string, string>();
	let offset = 0;
	while (offset < advertisement.length) {
		const digits = advertisement.toString(
			'latin1',
			offset,
			offset + LENGTH_DIGITS
		);
		if (!LENGTH_PATTERN.test(digits)) {
			throw new SyntaxError('The git reference advertisement is malformed');
		}
		const length = Math.max(
			Number.parseInt(digits, LENGTH_RADIX),
			LENGTH_DIGITS
		);
		const line = advertisement.toString(
			'utf8',
			offset + LENGTH_DIGITS,
			offset + length
		);
		const { commit, name } = REFERENCE_PATTERN.exec(line)?.groups ?? {};
		if (commit && name) references.set(name, commit);
		offset += length;
	}
	return references;
}

export function referenceCommit(
	references: ReadonlyMap<string, string>,
	reference: string
): string | null {
	if (GIT_COMMIT_PATTERN.test(reference)) return reference;
	const { BRANCH_PREFIX, TAG_PREFIX, REFERENCE_PREFIX, PEELED_SUFFIX } =
		GIT_REFERENCES;
	const names = reference.startsWith(REFERENCE_PREFIX)
		? [`${reference}${PEELED_SUFFIX}`, reference]
		: [
				reference,
				`${BRANCH_PREFIX}${reference}`,
				`${TAG_PREFIX}${reference}${PEELED_SUFFIX}`,
				`${TAG_PREFIX}${reference}`,
			];
	for (const name of names) {
		const commit = references.get(name);
		if (commit) return commit;
	}
	return null;
}

export function branchNames(references: ReadonlyMap<string, string>): string[] {
	return [...references.keys()]
		.filter((name) => name.startsWith(GIT_REFERENCES.BRANCH_PREFIX))
		.map((name) => name.slice(GIT_REFERENCES.BRANCH_PREFIX.length));
}
