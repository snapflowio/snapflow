/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { sha256Hex } from '../../../common/utils/sha256.util';
import {
	SANCTIONS_LIST_LABEL,
	SANCTIONS_LIST_MINIMUM_RECORDS,
	SANCTIONS_LIST_SYNC,
	SANCTIONS_PUBLICATION_DIGEST,
} from '../../constants/sanctions.constants';
import type { SanctionsListSource as SanctionsListSourceEntity } from '../../entities/sanctions/sanctions-list-source.entity';
import type { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import type {
	ParsedSanctionsList,
	SanctionsListPublication,
} from '../../types/sanctions.types';
import type { SanctionedPartyFields } from './sanctioned-party-fields.util';

export type StoredListState = Pick<
	SanctionsListSourceEntity,
	'publishedAt' | 'partyCount' | 'addressCount' | 'approvedDigest'
>;

export function publicationAddressCount(
	publication: Pick<ParsedSanctionsList, 'parties'>
): number {
	return new Set(
		publication.parties.flatMap(({ addresses }) =>
			addresses.map(({ address }) => address)
		)
	).size;
}

export function publicationDigest(
	parties: readonly Pick<
		SanctionedPartyFields,
		'entryId' | 'contentHash' | 'searchText'
	>[]
): string {
	return sha256Hex(
		parties
			.map(({ entryId, contentHash, searchText }) =>
				[entryId, contentHash, searchText].join(
					SANCTIONS_PUBLICATION_DIGEST.FIELD_SEPARATOR
				)
			)
			.sort()
			.join(SANCTIONS_PUBLICATION_DIGEST.ENTRY_SEPARATOR)
	);
}

export function sanctionsPublication(
	source: SanctionsListSource,
	parsed: ParsedSanctionsList
): SanctionsListPublication {
	const count = parsed.parties.length;
	if (
		parsed.declaredRecordCount !== null &&
		parsed.declaredRecordCount !== count
	) {
		throw new Error(
			`The ${source} list reports ${parsed.declaredRecordCount} records but contains ${count}`
		);
	}
	const minimum = SANCTIONS_LIST_MINIMUM_RECORDS[source];
	if (count < minimum) {
		throw new Error(
			`The ${source} list contains ${count} records, fewer than the ${minimum} a complete publication has`
		);
	}
	return { ...parsed, source };
}

export function assertPublicationSupersedes(
	publication: SanctionsListPublication,
	stored: StoredListState | null
): void {
	if (!stored) return;
	if (publication.publishedAt < stored.publishedAt) {
		throw new Error(
			`The ${publication.source} list was published ${publication.publishedAt.toISOString()}, before the stored ${stored.publishedAt.toISOString()} one; keeping the stored list`
		);
	}
}

function gainedTooMuch(
	gain: number,
	stored: number,
	fraction: number
): boolean {
	return (
		gain >
		Math.max(
			Math.ceil(stored * fraction),
			SANCTIONS_LIST_SYNC.MINIMUM_GAIN_ALLOWANCE
		)
	);
}

function droppedTooFar(listed: number, stored: number): boolean {
	if (stored > 0 && listed === 0) return true;
	return (
		stored - listed >
		Math.max(
			Math.ceil(stored * SANCTIONS_LIST_SYNC.MAXIMUM_DROP_FRACTION),
			SANCTIONS_LIST_SYNC.MINIMUM_DROP_ALLOWANCE
		)
	);
}

export function publicationHoldReason(
	publication: SanctionsListPublication,
	digest: string,
	stored: StoredListState | null
): string | null {
	if (!stored || stored.approvedDigest === digest) return null;
	const parties = publication.parties.length;
	const addresses = publicationAddressCount(publication);
	const label = `The ${SANCTIONS_LIST_LABEL[publication.source]} version ${publication.version}`;
	const approval =
		'more than a normal update; approve it under Admin, Sanctions lists before it is stored';
	if (
		gainedTooMuch(
			addresses - stored.addressCount,
			stored.addressCount,
			SANCTIONS_LIST_SYNC.MAXIMUM_ADDRESS_GAIN_FRACTION
		) ||
		gainedTooMuch(
			parties - stored.partyCount,
			stored.partyCount,
			SANCTIONS_LIST_SYNC.MAXIMUM_PARTY_GAIN_FRACTION
		)
	) {
		return `${label} adds ${parties - stored.partyCount} parties and ${addresses - stored.addressCount} EVM addresses in one publication, ${approval}`;
	}
	if (
		droppedTooFar(parties, stored.partyCount) ||
		droppedTooFar(addresses, stored.addressCount)
	) {
		return `${label} names ${parties} parties and ${addresses} EVM addresses, down from ${stored.partyCount} and ${stored.addressCount}, ${approval}`;
	}
	return null;
}
