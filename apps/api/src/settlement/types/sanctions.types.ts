/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { Address } from 'viem';
import type { SanctionedPartyKind } from '../enums/sanctions/sanctioned-party-kind.enum';
import type { SanctionsCaseStrength } from '../enums/sanctions/sanctions-case-strength.enum';
import type { SanctionsListSource } from '../enums/sanctions/sanctions-list-source.enum';

export type SanctionsMatchStrength =
	| typeof SanctionsCaseStrength.STRONG
	| typeof SanctionsCaseStrength.POSSIBLE;

export interface SanctionsCaseSource {
	readonly source: SanctionsListSource;
	readonly entryId: string;
	readonly score: number;
	readonly contentHash: string;
	readonly strength: SanctionsMatchStrength;
}

export interface SanctionsClearedMatch
	extends Pick<
		SanctionsCaseSource,
		'source' | 'entryId' | 'contentHash' | 'strength'
	> {
	readonly subjectHash: string;
}

export interface ListedAddress {
	readonly address: Address;
	readonly currency: string;
}

export interface SanctionedPartyRecord {
	readonly entryId: string;
	readonly kind: SanctionedPartyKind;
	readonly names: readonly string[];
	readonly dobYears: readonly number[];
	readonly nationalities: readonly string[];
	readonly countries: readonly string[];
	readonly programs: readonly string[];
	readonly addresses: readonly ListedAddress[];
}

export interface ParsedSanctionsList {
	readonly version: string;
	readonly publishedAt: Date;
	readonly declaredRecordCount: number | null;
	readonly parties: readonly SanctionedPartyRecord[];
}

export type SanctionsListParser = (
	chunks: AsyncIterable<string>
) => Promise<ParsedSanctionsList>;

export interface SanctionsListPublication extends ParsedSanctionsList {
	readonly source: SanctionsListSource;
}

export type SanctionsMatch = SanctionsCaseSource;

export interface SanctionsScreening {
	readonly strength: SanctionsMatchStrength | null;
	readonly matches: readonly SanctionsMatch[];
}

export interface ScreenedSubject {
	readonly names: readonly string[];
	readonly address: Address | null;
	readonly countries: readonly string[];
}

export interface SanctionsListEntry {
	readonly source: SanctionsListSource;
	readonly entryId: string;
}

export interface PartyDelta {
	readonly source: SanctionsListSource;
	readonly changedAfter: Date | null;
}

export interface SanctionsListStored {
	readonly held: string | null;
	readonly changedParties: number;
	readonly removedParties: number;
	readonly addedAddresses: number;
}
