/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { type Address, sha256, stringToHex } from 'viem';
import { chunks } from '../../../common/utils/array-chunks.util';
import { addSeconds } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { PaymentWalletErrorCode } from '../../constants/payment-wallet.constants';
import {
	SANCTIONS_ADDRESS_MATCH_SCORE,
	SANCTIONS_LIST_SYNC,
	SANCTIONS_NAME_MATCH,
} from '../../constants/sanctions.constants';
import { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import { SanctionsListSource as SanctionsListSourceEntity } from '../../entities/sanctions/sanctions-list-source.entity';
import { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import { decidedAddressMatches } from '../../queries/sanctions/decided-address-matches.query';
import { sanctionedAddressMatches } from '../../queries/sanctions/sanctioned-address-matches.query';
import { sanctionedPartyCandidateIds } from '../../queries/sanctions/sanctioned-party-candidates.query';
import type {
	PartyDelta,
	SanctionsClearedMatch,
	SanctionsMatch,
	SanctionsScreening,
	ScreenedSubject,
} from '../../types/sanctions.types';
import { countryCodes } from '../../utils/sanctions/country-code.util';
import { nameCandidatePatterns } from '../../utils/sanctions/name-candidate.util';
import {
	addressSanctionsMatchStrength,
	bestNameScore,
	nameSanctionsMatchStrength,
} from '../../utils/sanctions/name-match.util';
import { normalizedNames } from '../../utils/sanctions/name-normalize.util';
import { undecidedMatches } from '../../utils/sanctions/sanctions-decided-match.util';
import { screeningOf } from '../../utils/sanctions/sanctions-strength.util';

export interface ScreeningScope {
	readonly delta?: PartyDelta;
	readonly cleared?: readonly SanctionsClearedMatch[];
}

function addressContentHash(
	source: SanctionsListSource,
	entryId: string,
	address: Address
): string {
	return sha256(
		stringToHex(
			[source, entryId, address.toLowerCase()].join(
				SANCTIONS_NAME_MATCH.ADDRESS_CONTENT_SEPARATOR
			)
		)
	);
}

@Injectable()
export class SanctionsScreeningService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService
	) {}

	async screenAddress(
		address: Address,
		organizationId: string | null
	): Promise<SanctionsScreening> {
		const manager = this.entityManager.fork();
		await this.assertAvailable(manager, LockMode.NONE);
		return this.screen(
			manager,
			{ names: [], address, countries: [] },
			{
				cleared: organizationId
					? await decidedAddressMatches(manager, organizationId, address)
					: [],
			}
		);
	}

	async assertAvailable(
		manager: EntityManager,
		lockMode: LockMode
	): Promise<void> {
		const sdn = await manager.findOne(
			SanctionsListSourceEntity,
			{ source: SanctionsListSource.OFAC_SDN },
			{ lockMode, fields: ['syncedAt'] }
		);
		const now = await databaseNow(manager);
		if (
			!sdn ||
			sdn.syncedAt <= addSeconds(now, -SANCTIONS_LIST_SYNC.STALE_SECONDS)
		) {
			throw new ServiceUnavailableException({
				code: PaymentWalletErrorCode.SANCTIONS_SCREENING_UNAVAILABLE,
				message: 'Sanctions screening is unavailable; retry shortly',
			});
		}
	}

	async screen(
		manager: EntityManager,
		subject: ScreenedSubject,
		scope: ScreeningScope = {}
	): Promise<SanctionsScreening> {
		const matches = [
			...(subject.address && !scope.delta
				? await this.addressMatches(manager, subject.address)
				: []),
			...(await this.nameMatches(manager, subject, scope.delta)),
		];
		return screeningOf(undecidedMatches(matches, scope.cleared ?? [], subject));
	}

	private async addressMatches(
		manager: EntityManager,
		address: Address
	): Promise<SanctionsMatch[]> {
		const listed = await sanctionedAddressMatches(manager, address);
		return listed.map(({ source, entryId, contentHash }) => ({
			source,
			entryId,
			score: SANCTIONS_ADDRESS_MATCH_SCORE,
			contentHash: contentHash ?? addressContentHash(source, entryId, address),
			strength: addressSanctionsMatchStrength(source),
		}));
	}

	private async nameMatches(
		manager: EntityManager,
		subject: ScreenedSubject,
		delta: PartyDelta | undefined
	): Promise<SanctionsMatch[]> {
		const identity = {
			nameKeys: normalizedNames(subject.names),
			countries: countryCodes(subject.countries),
		};
		const scores = this.config.get('sanctions.nameScores');
		const candidateIds = await sanctionedPartyCandidateIds(
			manager,
			nameCandidatePatterns(identity.nameKeys, scores.review),
			delta
		);
		const matches: SanctionsMatch[] = [];
		for (const ids of chunks(
			candidateIds,
			SANCTIONS_NAME_MATCH.CANDIDATE_BATCH_SIZE
		)) {
			const parties = await manager.find(
				SanctionedParty,
				{ id: { $in: ids } },
				{ disableIdentityMap: true }
			);
			for (const party of parties) {
				const score = bestNameScore(identity.nameKeys, party.nameKeys);
				const strength = nameSanctionsMatchStrength(
					score,
					identity,
					party,
					scores
				);
				if (!strength) continue;
				matches.push({
					source: party.source,
					entryId: party.entryId,
					score,
					contentHash: party.contentHash,
					strength,
				});
			}
		}
		return matches;
	}
}
