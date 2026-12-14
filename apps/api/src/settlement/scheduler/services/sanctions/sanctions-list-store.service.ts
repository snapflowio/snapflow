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
import { Injectable } from '@nestjs/common';
import type { Address } from 'viem';
import { TypedConfigService } from '../../../../config/services/typed-config.service';
import { databaseNow } from '../../../../infra/database/utils/database-time.util';
import {
	SANCTIONS_LIST_SYNC_ID,
	SanctionsPendingAlertKind,
} from '../../../constants/sanctions.constants';
import { SanctionedAddress } from '../../../entities/sanctioned-address.entity';
import { SanctionsListSync } from '../../../entities/sanctions-list-sync.entity';
import { holdDepositsFromPayers } from '../../../queries/sanctions-hold.query';
import {
	blockedPayoutWallets,
	rescreenPayoutWallets,
	teamPayersAmong,
} from '../../../queries/sanctions-screening.query';
import { SettlementWakeService } from '../../../services/settlement-wake.service';
import type {
	SanctionedWallet,
	SanctionsListChanges,
	SdnPublication,
} from '../../../types/sanctions.types';
import { configuredEscrow } from '../../../utils/escrow/escrow-identity.util';
import { diffSanctionedAddresses } from '../../../utils/sanctions/sanctioned-address-diff.util';
import { queueSanctionsAlerts } from '../../../utils/sanctions/sanctions-pending-alert.util';
import { assertPublicationSupersedes } from '../../../utils/sanctions/sdn-publication.util';

interface AddressChanges {
	added: Address[];
	removed: Address[];
}

@Injectable()
export class SanctionsListStoreService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly wakes: SettlementWakeService
	) {}

	store(publication: SdnPublication): Promise<SanctionsListChanges> {
		return this.entityManager.fork().transactional(async (manager) => {
			const now = await databaseNow(manager);
			const sync = await manager.findOne(
				SanctionsListSync,
				{ id: SANCTIONS_LIST_SYNC_ID },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			assertPublicationSupersedes(publication, sync);
			const { added, removed } = await this.replaceAddresses(
				manager,
				publication,
				now
			);
			const state = {
				publishedAt: publication.publishedAt,
				recordCount: publication.recordCount,
				addressCount: publication.addresses.length,
				syncedAt: now,
			};
			if (sync) manager.assign(sync, state);
			else manager.create(SanctionsListSync, state);
			await manager.flush();
			const escrow = configuredEscrow(this.config);
			const blockedPayouts = await rescreenPayoutWallets(manager);
			await this.wakePayoutOrganizations(manager, blockedPayouts);
			const blocked = [
				...blockedPayouts,
				...(await teamPayersAmong(manager, escrow, added)),
			];
			const delisted = [
				...(await blockedPayoutWallets(manager, removed)),
				...(await teamPayersAmong(manager, escrow, removed)),
			];
			await holdDepositsFromPayers(manager, escrow, added);
			queueSanctionsAlerts(manager, SanctionsPendingAlertKind.MATCH, blocked);
			queueSanctionsAlerts(
				manager,
				SanctionsPendingAlertKind.DELISTED,
				delisted
			);
			return { added: added.length, removed, blocked, delisted };
		});
	}

	private async replaceAddresses(
		manager: EntityManager,
		publication: SdnPublication,
		listedAt: Date
	): Promise<AddressChanges> {
		const stored = await manager.find(SanctionedAddress, {});
		const diff = diffSanctionedAddresses(stored, publication.addresses);
		for (const listed of diff.added) {
			manager.create(SanctionedAddress, { ...listed, listedAt });
		}
		for (const [entry, listed] of diff.changed) {
			manager.assign(entry, {
				sdnEntryUid: listed.sdnEntryUid,
				entityName: listed.entityName,
				currency: listed.currency,
			});
		}
		for (const entry of diff.removed) manager.remove(entry);
		return {
			added: diff.added.map(({ address }) => address),
			removed: diff.removed.map(({ address }) => address),
		};
	}

	private async wakePayoutOrganizations(
		manager: EntityManager,
		wallets: readonly SanctionedWallet[]
	): Promise<void> {
		const organizationIds = new Set(
			wallets.map(({ organizationId }) => organizationId)
		);
		for (const organizationId of organizationIds) {
			await this.wakes.wakeOrganizationMachines(manager, organizationId);
		}
	}
}
