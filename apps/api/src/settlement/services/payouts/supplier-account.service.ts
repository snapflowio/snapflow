/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable } from '@nestjs/common';
import {
	type HostEarnings,
	type PayoutPin,
	snapflowSupplierPayoutsAbi,
} from '@snapflow/contracts/payouts';
import type { Address, PublicClient } from 'viem';
import { chunks } from '../../../common/utils/array-chunks.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { HOST_EARNINGS_READ_BATCH_SIZE } from '../../constants/host-payouts.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';

@Injectable()
export class SupplierAccountService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	projected(
		hostAddress: Address,
		manager: EntityManager = this.entityManager.fork()
	): Promise<SupplierAccount | null> {
		return manager.findOne(SupplierAccount, {
			...configuredPayouts(this.config),
			hostAddress,
		});
	}

	projectedForOrganization(
		organizationId: string,
		manager: EntityManager = this.entityManager.fork()
	): Promise<SupplierAccount[]> {
		return manager.find(SupplierAccount, {
			...configuredPayouts(this.config),
			hostOrganizationId: organizationId,
		});
	}

	nonce(host: Address): Promise<bigint> {
		return this.client.readContract({
			...this.contract(),
			functionName: 'nonces',
			args: [host],
		});
	}

	payoutPin(host: Address): Promise<PayoutPin> {
		return this.client.readContract({
			...this.contract(),
			functionName: 'payoutOf',
			args: [host],
		});
	}

	earnings(host: Address): Promise<HostEarnings> {
		return this.client.readContract({
			...this.contract(),
			functionName: 'hostEarningsOf',
			args: [host],
		});
	}

	async earningsMany(
		hosts: readonly Address[],
		blockNumber?: bigint
	): Promise<Map<Address, HostEarnings>> {
		const unique = [...new Set(hosts)];
		const earnings = new Map<Address, HostEarnings>();
		for (const batch of chunks(unique, HOST_EARNINGS_READ_BATCH_SIZE)) {
			const summaries = await this.client.readContract({
				...this.contract(),
				functionName: 'hostEarningsMany',
				args: [batch],
				blockNumber,
			});
			batch.forEach((host, index) => {
				earnings.set(host, summaries[index]);
			});
		}
		return earnings;
	}

	private contract() {
		return {
			address: this.config.get('settlement.supplierPayoutsAddress'),
			abi: snapflowSupplierPayoutsAbi,
		} as const;
	}
}
