/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SanctionedAddress } from '../../entities/sanctions/sanctioned-address.entity';
import { SanctionedParty } from '../../entities/sanctions/sanctioned-party.entity';
import { SanctionsListSource } from '../../entities/sanctions/sanctions-list-source.entity';
import type {
	SanctionedPartyRecord,
	SanctionsListEntry,
	SanctionsListPublication,
	SanctionsListStored,
} from '../../types/sanctions.types';
import {
	type SanctionedPartyFields,
	sanctionedPartyFields,
} from '../../utils/sanctions/sanctioned-party-fields.util';
import {
	assertPublicationSupersedes,
	publicationAddressCount,
	publicationDigest,
	publicationHoldReason,
} from '../../utils/sanctions/sanctions-publication.util';
import { SanctionsCaseService } from './sanctions-case.service';

interface ListedParty {
	readonly record: SanctionedPartyRecord;
	readonly fields: SanctionedPartyFields;
}

interface PartyChanges {
	readonly changedParties: number;
	readonly removedEntries: SanctionsListEntry[];
	readonly partyIdByEntry: ReadonlyMap<string, string>;
}

const NOTHING_STORED: Omit<SanctionsListStored, 'held'> = {
	changedParties: 0,
	removedParties: 0,
	addedAddresses: 0,
};

const NOT_HELD = {
	heldVersion: null,
	heldDigest: null,
	heldReason: null,
	heldAt: null,
} as const;

@Injectable()
export class SanctionsListStoreService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cases: SanctionsCaseService
	) {}

	store(publication: SanctionsListPublication): Promise<SanctionsListStored> {
		return this.entityManager.fork().transactional(async (manager) => {
			const now = await databaseNow(manager);
			const stored = await manager.findOne(
				SanctionsListSource,
				{ source: publication.source },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			assertPublicationSupersedes(publication, stored);
			const listed = publication.parties.map((record) => ({
				record,
				fields: sanctionedPartyFields(publication.source, record),
			}));
			const digest = publicationDigest(listed.map(({ fields }) => fields));
			if (stored?.contentDigest === digest) {
				manager.assign(stored, {
					...NOT_HELD,
					version: publication.version,
					publishedAt: publication.publishedAt,
					syncedAt: now,
				});
				return { ...NOTHING_STORED, held: null };
			}
			const held = publicationHoldReason(publication, digest, stored);
			if (stored && held !== null) {
				manager.assign(stored, {
					heldVersion: publication.version,
					heldDigest: digest,
					heldReason: held,
					heldAt: stored.heldDigest === digest ? stored.heldAt : now,
				});
				return { ...NOTHING_STORED, held };
			}
			const parties = await this.replaceParties(
				manager,
				publication,
				listed,
				now
			);
			const addedAddresses = await this.replaceAddresses(
				manager,
				publication,
				parties.partyIdByEntry,
				now
			);
			const state = {
				...NOT_HELD,
				version: publication.version,
				publishedAt: publication.publishedAt,
				recordCount: publication.parties.length,
				partyCount: publication.parties.length,
				addressCount: publicationAddressCount(publication),
				contentDigest: digest,
				syncedAt: now,
				changedAt: now,
			};
			if (stored) manager.assign(stored, state);
			else
				manager.create(SanctionsListSource, {
					source: publication.source,
					...state,
				});
			await manager.flush();
			await this.cases.markDelistingCandidates(manager, parties.removedEntries);
			return {
				held: null,
				changedParties: parties.changedParties,
				removedParties: parties.removedEntries.length,
				addedAddresses,
			};
		});
	}

	private async replaceParties(
		manager: EntityManager,
		publication: SanctionsListPublication,
		listed: readonly ListedParty[],
		now: Date
	): Promise<PartyChanges> {
		const stored = await manager.find(
			SanctionedParty,
			{ source: publication.source },
			{ fields: ['id', 'entryId', 'contentHash', 'searchText'] }
		);
		const storedByEntry = new Map(
			stored.map((party) => [party.entryId, party])
		);
		const partyIdByEntry = new Map<string, string>();
		let changedParties = 0;
		for (const { record, fields } of listed) {
			const known = storedByEntry.get(record.entryId);
			storedByEntry.delete(record.entryId);
			if (known) {
				partyIdByEntry.set(record.entryId, known.id);
				if (
					known.contentHash === fields.contentHash &&
					known.searchText === fields.searchText
				) {
					continue;
				}
				await manager.nativeUpdate(
					SanctionedParty,
					{ id: known.id },
					{ ...fields, updatedAt: now }
				);
				changedParties += 1;
				continue;
			}
			const id = randomUUID();
			manager.create(SanctionedParty, {
				...fields,
				id,
				listedAt: now,
				updatedAt: now,
			});
			partyIdByEntry.set(record.entryId, id);
			changedParties += 1;
		}
		const removed = [...storedByEntry.values()];
		if (removed.length > 0) {
			await manager.nativeDelete(SanctionedParty, {
				id: { $in: removed.map(({ id }) => id) },
			});
		}
		await manager.flush();
		return {
			changedParties,
			partyIdByEntry,
			removedEntries: removed.map(({ entryId }) => ({
				source: publication.source,
				entryId,
			})),
		};
	}

	private async replaceAddresses(
		manager: EntityManager,
		publication: SanctionsListPublication,
		partyIdByEntry: ReadonlyMap<string, string>,
		listedAt: Date
	): Promise<number> {
		const stored = await manager.find(SanctionedAddress, {
			source: publication.source,
		});
		const storedByAddress = new Map(
			stored.map((entry) => [entry.address, entry])
		);
		const listed = new Set<string>();
		let added = 0;
		for (const party of publication.parties) {
			for (const { address, currency } of party.addresses) {
				if (listed.has(address)) continue;
				listed.add(address);
				const fields = {
					partyId: partyIdByEntry.get(party.entryId) ?? null,
					entryId: party.entryId,
					currency,
				};
				const known = storedByAddress.get(address);
				if (known) {
					manager.assign(known, fields);
					continue;
				}
				manager.create(SanctionedAddress, {
					...fields,
					address,
					source: publication.source,
					listedAt,
				});
				added += 1;
			}
		}
		for (const entry of stored) {
			if (!listed.has(entry.address)) manager.remove(entry);
		}
		await manager.flush();
		return added;
	}
}
