/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import { type Address, encodeFunctionData, type PublicClient } from 'viem';
import { errorMessage } from '../../../common/utils/error/error.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	RELAYER_SIMULATION_BLOCK_TAG,
	SETTLEMENT_PUBLIC_CLIENT,
} from '../../constants/settlement.constants';
import { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { organizationDepositingAddresses } from '../../queries/sanctions/depositing-addresses.query';
import { serviceStoppingCases } from '../../queries/sanctions/service-stopping-cases.query';
import { OperatorTransactionService } from '../operator/operator-transaction.service';

@Injectable()
export class SanctionsDepositDenialService {
	private readonly logger = new Logger(SanctionsDepositDenialService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly transactions: OperatorTransactionService
	) {}

	async denyDue(): Promise<void> {
		const cases = await serviceStoppingCases(this.entityManager.fork());
		const denied = new Set<string>();
		for (const found of cases) {
			if (!found.organizationId || denied.has(found.organizationId)) continue;
			denied.add(found.organizationId);
			try {
				await this.deny(found, found.organizationId);
			} catch (error) {
				this.logger.error(
					`Denying deposits for sanctions case ${found.id} failed; retrying on the next run: ${errorMessage(error)}`
				);
			}
		}
	}

	private async deny(
		found: SanctionsCase,
		organizationId: string
	): Promise<void> {
		const addresses = await organizationDepositingAddresses(
			this.entityManager.fork(),
			organizationId
		);
		const escrowAddress = this.config.get('settlement.escrowAddress');
		const allowed: Address[] = [];
		for (const account of addresses) {
			const open = await this.client.readContract({
				address: escrowAddress,
				abi: snapflowEscrowAbi,
				functionName: 'depositAllowed',
				args: [account],
				blockTag: RELAYER_SIMULATION_BLOCK_TAG,
			});
			if (open) allowed.push(account);
		}
		if (allowed.length === 0) return;
		for (const [index, account] of allowed.entries()) {
			const last = index === allowed.length - 1;
			await this.transactions.send(
				SettlementTransactionKind.DENY_DEPOSITS,
				{
					to: escrowAddress,
					data: encodeFunctionData({
						abi: snapflowEscrowAbi,
						functionName: 'denyDeposits',
						args: [account],
					}),
				},
				{},
				last
					? async (manager, hash) => {
							const current = await manager.findOneOrFail(SanctionsCase, {
								id: found.id,
							});
							current.depositsDeniedTxHash = hash;
						}
					: undefined
			);
		}
		this.logger.log(
			`Denied deposits from ${allowed.length} addresses of organization ${organizationId} for sanctions case ${found.id}`
		);
	}
}
