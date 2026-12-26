/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable } from '@nestjs/common';
import { safeL2Abi } from '@snapflow/contracts/safe';
import {
	type Address,
	erc20Abi,
	type Hash,
	type Hex,
	isAddressEqual,
	type PublicClient,
} from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import type { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import { teamWalletAddress } from '../../queries/wallets/team-wallet-owners.query';
import type { EscrowIdentity } from '../../types/escrow.types';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { carriesRefundReference } from '../../utils/refunds/refund-reference.util';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { SettlementLogReaderService } from '../events/settlement-log-reader.service';

export interface TreasuryTransfer {
	to: Address;
	value: bigint;
	transactionHash: Hash;
}

export type RefundPayable = Pick<
	CustomerRefund,
	'id' | 'amountMicroUsd' | 'customerOrganizationId'
>;

@Injectable()
export class TreasuryTransferReaderService {
	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly terms: SettlementTermsService,
		private readonly logs: SettlementLogReaderService
	) {}

	get cursor(): EscrowIdentity {
		return {
			chainId: configuredEscrow(this.config).chainId,
			contractAddress: this.config.get('settlement.usdcAddress'),
		};
	}

	async firstUnscannedBlock(manager: EntityManager): Promise<bigint> {
		const scanned = await manager.findOne(SettlementChainCursor, this.cursor);
		return scanned
			? BigInt(scanned.lastIndexedBlock + 1)
			: BigInt(this.config.get('settlement.supplierPayoutsDeploymentBlock'));
	}

	async unscanned(
		manager: EntityManager,
		untilBlock?: bigint
	): Promise<TreasuryTransfer[]> {
		const fromBlock = await this.firstUnscannedBlock(manager);
		const toBlock = untilBlock ?? (await this.client.getBlockNumber());
		return fromBlock > toBlock ? [] : this.transfers(fromBlock, toBlock);
	}

	async payment(
		manager: EntityManager,
		refund: RefundPayable,
		transfers: readonly TreasuryTransfer[]
	): Promise<TreasuryTransfer | null> {
		const amountMicroUsd = microUsd(refund.amountMicroUsd);
		const sameAmount = transfers.filter(
			({ value }) => value === amountMicroUsd
		);
		if (sameAmount.length === 0) return null;
		const teamSafe = await teamWalletAddress(
			manager,
			configuredEscrow(this.config),
			refund.customerOrganizationId
		);
		if (!teamSafe) return null;
		for (const transfer of sameAmount) {
			if (
				isAddressEqual(transfer.to, teamSafe) &&
				carriesRefundReference(
					await this.input(transfer.transactionHash),
					refund.id
				)
			) {
				return transfer;
			}
		}
		return null;
	}

	async safeNonce(): Promise<bigint> {
		const { treasury } = await this.terms.governed();
		return this.client.readContract({
			address: treasury,
			abi: safeL2Abi,
			functionName: 'nonce',
		});
	}

	async input(transactionHash: Hash): Promise<Hex> {
		const { input } = await this.client.getTransaction({
			hash: transactionHash,
		});
		return input;
	}

	async transfers(
		fromBlock: bigint,
		toBlock: bigint
	): Promise<TreasuryTransfer[]> {
		const { treasury } = await this.terms.governed();
		const logs = await this.logs.read({ fromBlock, toBlock }, (page) =>
			this.client.getContractEvents({
				address: this.config.get('settlement.usdcAddress'),
				abi: erc20Abi,
				eventName: 'Transfer',
				args: { from: treasury },
				strict: true,
				...page,
			})
		);
		return logs.map((log) => ({
			to: log.args.to,
			value: log.args.value,
			transactionHash: log.transactionHash,
		}));
	}
}
