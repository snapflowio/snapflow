/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { Address } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { SettlementEvent } from '../../entities/events/settlement-event.entity';
import { HostWithdrawal } from '../../entities/payouts/host-withdrawal.entity';
import { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { hostKeyOwner } from '../../queries/host-keys.query';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { lockEscrow } from '../../utils/escrow/escrow-lock.util';
import { SettlementLedgerService } from '../ledger/settlement-ledger.service';

@Injectable()
export class SettlementAttributionService {
	constructor(
		private readonly config: TypedConfigService,
		private readonly ledger: SettlementLedgerService
	) {}

	async attributeTeamWallet(
		manager: EntityManager,
		organizationId: string,
		address: Address
	): Promise<void> {
		const escrow = configuredEscrow(this.config);
		await lockEscrow(manager, escrow);
		const events = await manager.find(SettlementEvent, {
			chainId: escrow.chainId,
			customerAddress: address,
			customerOrganizationId: null,
		});
		for (const event of events) event.customerOrganizationId = organizationId;
		await this.ledger.postAttributed(manager, events, null);
	}

	async attributeHostKey(
		manager: EntityManager,
		organizationId: string,
		address: Address
	): Promise<void> {
		const escrow = configuredEscrow(this.config);
		await lockEscrow(manager, escrow);
		const owner = await hostKeyOwner(manager, address);
		const unattributed = {
			chainId: escrow.chainId,
			hostAddress: address,
			hostOrganizationId: null,
		};
		const [events, accounts, withdrawals] = await Promise.all([
			manager.find(SettlementEvent, unattributed),
			manager.find(SupplierAccount, unattributed),
			manager.find(HostWithdrawal, unattributed),
		]);
		for (const event of events) event.hostOrganizationId = organizationId;
		for (const withdrawal of withdrawals) {
			withdrawal.hostOrganizationId = organizationId;
		}
		for (const account of accounts) {
			manager.assign(account, {
				hostOrganizationId: organizationId,
				machineId: owner?.machineId ?? null,
			});
		}
		await this.ledger.postAttributed(manager, events, null);
	}
}
