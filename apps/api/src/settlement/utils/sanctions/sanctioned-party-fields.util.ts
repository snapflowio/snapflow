/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { sha256, stringToHex } from 'viem';
import {
	SANCTIONS_NAME_MATCH,
	SANCTIONS_NAME_TOKEN_SEPARATOR,
} from '../../constants/sanctions.constants';
import type { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import type { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import type { SanctionedPartyRecord } from '../../types/sanctions.types';
import { normalizedNames } from './name-normalize.util';

export type SanctionedPartyFields = Omit<
	SanctionedParty,
	'id' | 'listedAt' | 'updatedAt'
>;

export function sanctionedPartySearchText(nameKeys: readonly string[]): string {
	return nameKeys
		.map((key) =>
			[
				SANCTIONS_NAME_TOKEN_SEPARATOR,
				key,
				SANCTIONS_NAME_TOKEN_SEPARATOR,
			].join('')
		)
		.join(SANCTIONS_NAME_MATCH.SEARCH_TEXT_SEPARATOR);
}

export function sanctionedPartyFields(
	source: SanctionsListSource,
	record: SanctionedPartyRecord
): SanctionedPartyFields {
	const nameKeys = normalizedNames(record.names);
	const content = {
		source,
		entryId: record.entryId,
		kind: record.kind,
		names: [...record.names],
		dobYears: [...record.dobYears],
		nationalities: [...record.nationalities],
		countries: [...record.countries],
		programs: [...record.programs],
		addresses: record.addresses.map(({ address, currency }) => [
			address,
			currency,
		]),
	};
	return {
		source,
		entryId: record.entryId,
		kind: record.kind,
		primaryName: record.names[0] ?? record.entryId,
		names: content.names,
		nameKeys,
		searchText: sanctionedPartySearchText(nameKeys),
		dobYears: content.dobYears,
		nationalities: content.nationalities,
		countries: content.countries,
		programs: content.programs,
		contentHash: sha256(stringToHex(JSON.stringify(content))),
	};
}
