/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SANCTIONS_LIST_TEXT } from '../../constants/sanctions-list-formats.constants';
import { SanctionedPartyKind } from '../../enums/sanctions/sanctioned-party-kind.enum';
import type {
	ListedAddress,
	SanctionedPartyRecord,
} from '../../types/sanctions.types';
import { countryCodes } from './country-code.util';
import { normalizedName } from './name-normalize.util';

export interface SanctionedPartyDraft {
	entryId: string;
	kind: SanctionedPartyKind;
	readonly primaryNames: string[];
	readonly aliases: string[];
	readonly dobYears: number[];
	readonly nationalities: string[];
	readonly countries: string[];
	readonly programs: string[];
	readonly addresses: ListedAddress[];
}

export const emptyPartyDraft = (): SanctionedPartyDraft => ({
	entryId: '',
	kind: SanctionedPartyKind.OTHER,
	primaryNames: [],
	aliases: [],
	dobYears: [],
	nationalities: [],
	countries: [],
	programs: [],
	addresses: [],
});

export function nameFromParts(parts: readonly (string | undefined)[]): string {
	return parts
		.flatMap((part) => part?.trim() || [])
		.join(SANCTIONS_LIST_TEXT.NAME_PART_SEPARATOR);
}

function distinctNames(names: readonly string[]): string[] {
	const byKey = new Map<string, string>();
	for (const name of names) {
		const spelled = name
			.replace(
				SANCTIONS_LIST_TEXT.WHITESPACE_PATTERN,
				SANCTIONS_LIST_TEXT.NAME_PART_SEPARATOR
			)
			.trim();
		const key = normalizedName(spelled);
		if (key.length > 0 && !byKey.has(key)) byKey.set(key, spelled);
	}
	return [...byKey.values()];
}

function distinctValues(values: readonly string[]): string[] {
	return [
		...new Set(values.map((value) => value.trim()).filter((value) => value)),
	];
}

function distinctAddresses(
	addresses: readonly ListedAddress[]
): ListedAddress[] {
	const byKey = new Map<string, ListedAddress>();
	for (const listed of addresses) {
		byKey.set(`${listed.address}${listed.currency}`, listed);
	}
	return [...byKey.values()];
}

export function sanctionedPartyRecord(
	draft: SanctionedPartyDraft
): SanctionedPartyRecord {
	if (!SANCTIONS_LIST_TEXT.ENTRY_ID_PATTERN.test(draft.entryId)) {
		throw new Error(
			`A sanctions list entry has the invalid id "${draft.entryId}"`
		);
	}
	return {
		entryId: draft.entryId,
		kind: draft.kind,
		names: distinctNames([...draft.primaryNames, ...draft.aliases]),
		dobYears: [...new Set(draft.dobYears)].sort((a, b) => a - b),
		nationalities: countryCodes(draft.nationalities),
		countries: countryCodes(draft.countries),
		programs: distinctValues(draft.programs),
		addresses: distinctAddresses(draft.addresses),
	};
}
