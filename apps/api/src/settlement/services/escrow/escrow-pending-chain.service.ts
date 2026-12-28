/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable } from '@nestjs/common';
import { erc20Abi, isAddressEqual, type PublicClient } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { AUTO_SWEEP_WAKE } from '../../constants/auto-sweep.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type {
	PendingAutoTopUpChangeDto,
	PendingWithdrawalChangeDto,
} from '../../dto/escrow/escrow-pending.dto';
import { PendingDepositKind } from '../../enums/escrow/pending-deposit-kind.enum';
import { PendingDepositStage } from '../../enums/escrow/pending-deposit-stage.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import type {
	ChainDeposit,
	ChainPendingChanges,
	PendingLog,
	PendingRange,
} from '../../types/escrow-pending.types';
import {
	confirmationsAt,
	emptyChainPendingChanges,
	newestLogFirst,
} from '../../utils/escrow/escrow-pending.util';
import { SettlementLogReaderService } from '../events/settlement-log-reader.service';

@Injectable()
export class EscrowPendingChainService {
	constructor(
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly logs: SettlementLogReaderService,
		private readonly wakes: ControlWakeService
	) {}

	async read(
		escrow: EscrowIdentity,
		range: PendingRange | null,
		latestBlock: bigint,
		safeBlock: bigint
	): Promise<ChainPendingChanges> {
		const logs = range ? await this.readLogs(range) : null;
		if (!logs) {
			return emptyChainPendingChanges(safeBlock);
		}
		const routedPayers = new Map(
			logs.routed.map((log) => [log.transactionHash, log.args.payer])
		);
		const timestamps = await this.logs.blockTimestamps([
			...logs.deposits,
			...logs.transfers,
			...logs.withdrawals,
			...logs.autoTopUps,
		]);
		const at = (log: PendingLog): string => {
			const timestamp = timestamps.get(log.blockNumber);
			if (timestamp === undefined) {
				throw new Error(`Block ${log.blockNumber} has no timestamp`);
			}
			return timestamp.toISOString();
		};
		const deposits: ChainDeposit[] = [
			...logs.deposits.map(
				(log): ChainDeposit => ({
					kind: PendingDepositKind.ESCROW,
					stage: PendingDepositStage.CONFIRMING,
					transactionHash: log.transactionHash,
					logIndex: log.logIndex,
					payerAddress: routedPayers.get(log.transactionHash) ?? log.args.payer,
					amountMicroUsd: log.args.amount.toString(),
					blockNumber: Number(log.blockNumber),
					blockTimestamp: at(log),
					confirmations: confirmationsAt(latestBlock, log.blockNumber),
				})
			),
			...logs.transfers
				.filter((log) => !isAddressEqual(log.args.from, escrow.contractAddress))
				.map(
					(log): ChainDeposit => ({
						kind: PendingDepositKind.WALLET,
						stage: PendingDepositStage.CONFIRMING,
						transactionHash: log.transactionHash,
						logIndex: log.logIndex,
						payerAddress: log.args.from,
						amountMicroUsd: log.args.value.toString(),
						blockNumber: Number(log.blockNumber),
						blockTimestamp: at(log),
						confirmations: confirmationsAt(latestBlock, log.blockNumber),
					})
				),
		];
		if (deposits.some(({ kind }) => kind === PendingDepositKind.WALLET)) {
			this.wakes.notify(AUTO_SWEEP_WAKE.topic, [AUTO_SWEEP_WAKE.id]);
		}
		const withdrawalChanges = logs.withdrawals.sort(newestLogFirst).map(
			(log): PendingWithdrawalChangeDto => ({
				kind: log.eventName,
				transactionHash: log.transactionHash,
				amountMicroUsd: log.args.amount.toString(),
				blockNumber: Number(log.blockNumber),
				blockTimestamp: at(log),
			})
		);
		const autoTopUpChanges = logs.autoTopUps.sort(newestLogFirst).map(
			(log): PendingAutoTopUpChangeDto => ({
				kind: log.eventName,
				payerAddress: log.args.payer,
				transactionHash: log.transactionHash,
				blockNumber: Number(log.blockNumber),
				blockTimestamp: at(log),
			})
		);
		return {
			safeBlock: Number(safeBlock),
			deposits,
			withdrawalChanges,
			autoTopUpChanges,
		};
	}

	private async readLogs(range: PendingRange) {
		const { wallet, fromBlock, toBlock, unindexedFromBlock } = range;
		const window = { fromBlock, toBlock };
		const [events, transfers] = await Promise.all([
			this.logs.settlementLogs(window),
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					address: this.config.get('settlement.usdcAddress'),
					abi: erc20Abi,
					eventName: 'Transfer',
					args: { to: wallet },
					strict: true,
					...page,
				})
			),
		]);
		const logs = events.map(({ log }) => log);
		const unindexed = <T extends PendingLog>(entries: readonly T[]): T[] =>
			entries.filter((log) => log.blockNumber >= unindexedFromBlock);
		return {
			deposits: unindexed(
				logs
					.filter((log) => log.eventName === 'Deposited')
					.filter((log) => isAddressEqual(log.args.customer, wallet))
			),
			routed: logs
				.filter((log) => log.eventName === 'RoutedDeposit')
				.filter((log) => isAddressEqual(log.args.customer, wallet)),
			transfers: unindexed(transfers),
			withdrawals: logs
				.filter(
					(log) =>
						log.eventName === 'WithdrawalRequested' ||
						log.eventName === 'WithdrawalCancelled' ||
						log.eventName === 'Withdrawn'
				)
				.filter((log) => isAddressEqual(log.args.account, wallet)),
			autoTopUps: unindexed(
				logs
					.filter(
						(log) =>
							log.eventName === 'AutoTopUpSet' ||
							log.eventName === 'AutoTopUpDisabled'
					)
					.filter((log) => isAddressEqual(log.args.customer, wallet))
			),
		};
	}
}
