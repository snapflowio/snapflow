/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Inject, Injectable } from '@nestjs/common';
import {
	snapflowDepositRouterAbi,
	snapflowEscrowAbi,
} from '@snapflow/contracts/escrow';
import { erc20Abi, isAddressEqual, type PublicClient } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { AUTO_SWEEP_WAKE } from '../../constants/auto-sweep.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type {
	PendingAutoTopUpChangeDto,
	PendingWithdrawalChangeDto,
} from '../../dto/escrow/escrow-pending.dto';
import type { PendingAutoTopUpChangeKind } from '../../enums/escrow/pending-auto-top-up-change-kind.enum';
import { PendingDepositKind } from '../../enums/escrow/pending-deposit-kind.enum';
import { PendingDepositStage } from '../../enums/escrow/pending-deposit-stage.enum';
import type { PendingWithdrawalChangeKind } from '../../enums/escrow/pending-withdrawal-change-kind.enum';
import type { EscrowIdentity } from '../../types/escrow.types';
import type {
	ChainDeposit,
	ChainPendingChanges,
	PendingAutoTopUpLog,
	PendingLog,
	PendingRange,
	PendingWithdrawalLog,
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
		const logs = range ? await this.readLogs(escrow, range) : null;
		if (!logs) {
			return emptyChainPendingChanges(safeBlock);
		}
		const routedPayers = new Map(
			logs.routed.map((log) => [log.transactionHash, log.args.payer])
		);
		const timestamps = await this.logs.blockTimestamps([
			...logs.deposits,
			...logs.transfers,
			...logs.withdrawals.flatMap(([, entries]) => entries),
			...logs.autoTopUps.flatMap(([, entries]) => entries),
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
		const withdrawalChanges = logs.withdrawals
			.flatMap(([kind, entries]) => entries.map((log) => ({ kind, log })))
			.sort((first, second) => newestLogFirst(first.log, second.log))
			.map(
				({ kind, log }): PendingWithdrawalChangeDto => ({
					kind,
					transactionHash: log.transactionHash,
					amountMicroUsd: log.args.amount.toString(),
					blockNumber: Number(log.blockNumber),
					blockTimestamp: at(log),
				})
			);
		const autoTopUpChanges = logs.autoTopUps
			.flatMap(([kind, entries]) => entries.map((log) => ({ kind, log })))
			.sort((first, second) => newestLogFirst(first.log, second.log))
			.map(
				({ kind, log }): PendingAutoTopUpChangeDto => ({
					kind,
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

	private async readLogs(escrow: EscrowIdentity, range: PendingRange) {
		const window = { fromBlock: range.fromBlock, toBlock: range.toBlock };
		const account = { account: range.wallet };
		const escrowEvents = {
			address: escrow.contractAddress,
			abi: snapflowEscrowAbi,
			strict: true,
		} as const;
		const routerEvents = {
			address: this.config.get('settlement.depositRouterAddress'),
			abi: snapflowDepositRouterAbi,
			strict: true,
		} as const;
		const customer = { customer: range.wallet };
		const [
			deposits,
			routed,
			transfers,
			requested,
			cancelled,
			withdrawn,
			autoTopUpSet,
			autoTopUpDisabled,
		] = await Promise.all([
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					...escrowEvents,
					...page,
					eventName: 'Deposited',
					args: customer,
				})
			),
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					...routerEvents,
					...page,
					eventName: 'RoutedDeposit',
					args: customer,
				})
			),
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					address: this.config.get('settlement.usdcAddress'),
					abi: erc20Abi,
					eventName: 'Transfer',
					args: { to: range.wallet },
					strict: true,
					...page,
				})
			),
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					...escrowEvents,
					...page,
					eventName: 'WithdrawalRequested',
					args: account,
				})
			),
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					...escrowEvents,
					...page,
					eventName: 'WithdrawalCancelled',
					args: account,
				})
			),
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					...escrowEvents,
					...page,
					eventName: 'Withdrawn',
					args: account,
				})
			),
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					...routerEvents,
					...page,
					eventName: 'AutoTopUpSet',
					args: customer,
				})
			),
			this.logs.read(window, (page) =>
				this.client.getContractEvents({
					...routerEvents,
					...page,
					eventName: 'AutoTopUpDisabled',
					args: customer,
				})
			),
		]);
		const withdrawals: [
			PendingWithdrawalChangeKind,
			readonly PendingWithdrawalLog[],
		][] = [
			['WithdrawalRequested', requested],
			['WithdrawalCancelled', cancelled],
			['Withdrawn', withdrawn],
		];
		const autoTopUps: [
			PendingAutoTopUpChangeKind,
			readonly PendingAutoTopUpLog[],
		][] = [
			['AutoTopUpSet', autoTopUpSet],
			['AutoTopUpDisabled', autoTopUpDisabled],
		];
		const unindexed = <T extends PendingLog>(entries: readonly T[]): T[] =>
			entries.filter((log) => log.blockNumber >= range.unindexedFromBlock);
		return {
			deposits: unindexed(deposits),
			routed,
			transfers: unindexed(transfers),
			withdrawals,
			autoTopUps: autoTopUps.map(
				([kind, entries]): [
					PendingAutoTopUpChangeKind,
					PendingAutoTopUpLog[],
				] => [kind, unindexed(entries)]
			),
		};
	}
}
