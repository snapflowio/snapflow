/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Inject,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import {
	type Address,
	encodeFunctionData,
	erc20Abi,
	type Hash,
	isAddressEqual,
	type PublicClient,
	parseEventLogs,
	type TransactionReceipt,
	TransactionReceiptNotFoundError,
} from 'viem';
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import {
	SANCTIONS_SAFE_BATCH,
	SanctionsCaseErrorCode,
} from '../../constants/sanctions.constants';
import { BlockedPropertyErrorCode } from '../../constants/sanctions-enforcement.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import type { SafeTransactionBatch } from '../../dto/safe/safe-transaction-batch.dto';
import {
	type BlockedPropertyBatchDto,
	toBlockedPropertyBatchDto,
} from '../../dto/sanctions/blocked-property-batch.dto';
import { BlockedPropertyBatch } from '../../entities/sanctions/blocked-property-batch.entity';
import { SanctionsCase } from '../../entities/sanctions/sanctions-case.entity';
import { BlockedPropertyBatchKind } from '../../enums/sanctions/blocked-property-batch-kind.enum';
import { SanctionsCaseStatus } from '../../enums/sanctions/sanctions-case-status.enum';
import { readyPayoutWallet } from '../../queries/payouts/payout-wallet.query';
import { unsettledBlockReductions } from '../../queries/sanctions/sanctions-enforcement.query';
import {
	confirmedCaseSince,
	hasServiceStopped,
} from '../../queries/sanctions/service-stopping-cases.query';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import {
	type SafeBatchCall,
	safeTransactionBatch,
} from '../../utils/safe/safe-transaction-batch.util';
import {
	type BlockedAmounts,
	batchAmounts,
	blockedPropertyStanding,
	blockedTotal,
	caseBlockedAmounts,
	pendingTransfer,
} from '../../utils/sanctions/blocked-property.util';
import { blockedPropertyBatchPosting } from '../../utils/sanctions/blocked-property-posting.util';
import { RELEASABLE_SANCTIONS_CASE_STATUSES } from '../../utils/sanctions/sanctions-enforcement.util';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { SpendableMarginService } from '../earnings/spendable-margin.service';
import { SanctionsEnforcementService } from './sanctions-enforcement.service';
import { SanctionsReportingService } from './sanctions-reporting.service';

interface UsdcTransfer {
	readonly to: Address;
	readonly amount: bigint;
}

interface CaseProperty {
	readonly found: SanctionsCase;
	readonly organizationId: string;
	readonly batches: BlockedPropertyBatch[];
}

@Injectable()
export class BlockedPropertyService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly terms: SettlementTermsService,
		private readonly margin: SpendableMarginService,
		private readonly enforcement: SanctionsEnforcementService,
		private readonly reporting: SanctionsReportingService,
		private readonly ledger: BillingLedgerService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	async list(caseId: string): Promise<BlockedPropertyBatchDto[]> {
		const batches = await this.entityManager
			.fork()
			.find(
				BlockedPropertyBatch,
				{ caseId },
				{ orderBy: { builtAt: QueryOrder.ASC, id: QueryOrder.ASC } }
			);
		return batches.map((batch) =>
			toBlockedPropertyBatchDto(batch, this.safeBatch(batch))
		);
	}

	buildTransfer(caseId: string, userId: string): Promise<SafeTransactionBatch> {
		return this.entityManager.fork().transactional(async (manager) => {
			const { found, organizationId, batches } = await this.unreleased(
				manager,
				caseId
			);
			const open = this.openBatch(batches, BlockedPropertyBatchKind.TRANSFER);
			if (open) return this.safeBatch(open);
			const standing = blockedPropertyStanding(batches);
			if (standing.open) throw this.releasePending();
			if ((await unsettledBlockReductions(manager, found.id)) > 0) {
				throw this.reductionsPending();
			}
			const pending = pendingTransfer(
				caseBlockedAmounts(found),
				standing.transferred
			);
			if (blockedTotal(pending) === 0n) {
				throw new ConflictException({
					code: SanctionsCaseErrorCode.NOTHING_TO_TRANSFER,
					message:
						'Every blocked amount of this case is already in the Blocked Property Safe',
				});
			}
			if (
				pending.unposted > 0n &&
				(await confirmedCaseSince(manager, organizationId)) === null
			) {
				throw new ConflictException({
					code: BlockedPropertyErrorCode.CASE_UNCONFIRMED,
					message:
						'Collected earnings of a match that staff have not confirmed are only held, not moved. Confirm the case before transferring them to the Blocked Property Safe',
				});
			}
			await this.assertMarginCovers(manager, pending);
			const blockedSafe = this.blockedPropertySafe();
			const { treasury } = await this.terms.governed();
			return this.safeBatch(
				await this.build(manager, found, BlockedPropertyBatchKind.TRANSFER, {
					amounts: pending,
					safeAddress: treasury,
					recipientAddress: blockedSafe,
					userId,
				})
			);
		});
	}

	buildRelease(caseId: string, userId: string): Promise<SafeTransactionBatch> {
		return this.entityManager.fork().transactional(async (manager) => {
			const property = await this.unreleased(manager, caseId);
			const { found, organizationId, batches } = property;
			const open = this.openBatch(batches, BlockedPropertyBatchKind.RELEASE);
			if (open) return this.safeBatch(open);
			const blocked = await this.releasable(manager, property);
			const wallet = await readyPayoutWallet(manager, organizationId);
			if (blocked.earnings > 0n && !wallet) {
				throw new ConflictException({
					code: SanctionsCaseErrorCode.RELEASE_WALLET_MISSING,
					message: 'The host has no payout wallet to release the property to',
				});
			}
			return this.safeBatch(
				await this.build(manager, found, BlockedPropertyBatchKind.RELEASE, {
					amounts: blocked,
					safeAddress: this.blockedPropertySafe(),
					recipientAddress: blocked.earnings > 0n ? wallet : null,
					userId,
				})
			);
		});
	}

	private async releasable(
		manager: EntityManager,
		{ found, organizationId, batches }: CaseProperty
	): Promise<BlockedAmounts> {
		if (!RELEASABLE_SANCTIONS_CASE_STATUSES.has(found.status)) {
			throw this.releaseRefused(
				'Blocked property is released only after the case is cleared, delisted or licensed'
			);
		}
		if (await hasServiceStopped(manager, organizationId)) {
			throw this.releaseRefused(
				'Another sanctions case still stops service for this organization'
			);
		}
		const standing = blockedPropertyStanding(batches);
		if (standing.open) {
			throw this.transferPending(
				'A transfer batch is still open; record it as executed or discard it first'
			);
		}
		if ((await unsettledBlockReductions(manager, found.id)) > 0) {
			throw this.reductionsPending();
		}
		const blocked = caseBlockedAmounts(found);
		if (blockedTotal(blocked) === 0n) {
			throw new ConflictException({
				code: SanctionsCaseErrorCode.NOTHING_TO_TRANSFER,
				message: 'The case holds no blocked host earnings',
			});
		}
		if (blockedTotal(pendingTransfer(blocked, standing.transferred)) > 0n) {
			throw this.transferPending(
				'Part of the blocked property is not in the Blocked Property Safe yet; build and execute the transfer first'
			);
		}
		return blocked;
	}

	async markExecuted(
		caseId: string,
		batchId: string,
		recordedHash: Hash
	): Promise<BlockedPropertyBatchDto> {
		const transactionHash = recordedHash.toLowerCase() as Hash;
		const planned = await this.entityManager
			.fork()
			.findOne(BlockedPropertyBatch, { id: batchId, caseId });
		if (!planned) throw this.batchNotFound();
		if (planned.executedTxHash === transactionHash) {
			return toBlockedPropertyBatchDto(planned, this.safeBatch(planned));
		}
		const receipt = await this.receipt(transactionHash);
		this.assertExecuted(planned, receipt);
		await this.assertMinedAfterBuild(planned, receipt);
		return this.entityManager.fork().transactional(async (manager) => {
			const { found, batches } = await this.caseProperty(manager, caseId);
			const batch = batches.find(({ id }) => id === batchId);
			if (!batch) throw this.batchNotFound();
			if (batch.executedTxHash === transactionHash) {
				return toBlockedPropertyBatchDto(batch, this.safeBatch(batch));
			}
			if (batch.executedAt !== null) {
				throw new ConflictException({
					code: BlockedPropertyErrorCode.BATCH_EXECUTED,
					message: 'This batch is already recorded with another transaction',
				});
			}
			const used = await manager.count(BlockedPropertyBatch, {
				executedTxHash: transactionHash,
			});
			if (used > 0) {
				throw new ConflictException({
					code: BlockedPropertyErrorCode.TRANSACTION_USED,
					message: 'Another batch is already recorded with this transaction',
				});
			}
			const executedAt = await databaseNow(manager);
			manager.assign(batch, { executedAt, executedTxHash: transactionHash });
			await this.ledger.post(
				manager,
				blockedPropertyBatchPosting(batch, {
					executedAt,
					transactionHash,
					blockNumber: Number(receipt.blockNumber),
				})
			);
			if (batch.kind === BlockedPropertyBatchKind.RELEASE) {
				if (found.status === SanctionsCaseStatus.LICENSED) {
					await this.reporting.createUnblockingReport(manager, found);
				}
				manager.assign(found, {
					blockedPropertyMicroUsd: ZERO_MICRO_USD,
					blockedUnpostedMicroUsd: ZERO_MICRO_USD,
				});
			}
			await manager.flush();
			return toBlockedPropertyBatchDto(batch, this.safeBatch(batch));
		});
	}

	discard(caseId: string, batchId: string): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const batch = await manager.findOne(
				BlockedPropertyBatch,
				{ id: batchId, caseId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!batch) throw this.batchNotFound();
			if (batch.executedAt !== null) {
				throw new ConflictException({
					code: BlockedPropertyErrorCode.BATCH_EXECUTED,
					message: 'An executed batch is a record and cannot be discarded',
				});
			}
			manager.remove(batch);
		});
	}

	private async caseProperty(
		manager: EntityManager,
		caseId: string
	): Promise<CaseProperty> {
		const { organizationId } =
			(await manager.findOne(
				SanctionsCase,
				{ id: caseId },
				{ fields: ['organizationId'] }
			)) ?? {};
		if (organizationId === undefined) {
			throw new NotFoundException({
				code: SanctionsCaseErrorCode.NOT_FOUND,
				message: 'No sanctions case has this id',
			});
		}
		if (organizationId === null) {
			throw new ConflictException({
				code: SanctionsCaseErrorCode.NOTHING_TO_TRANSFER,
				message: 'The case belongs to no organization and holds no earnings',
			});
		}
		await this.enforcement.refreshPropertyIn(manager, organizationId);
		const found = await manager.findOneOrFail(SanctionsCase, { id: caseId });
		const batches = await manager.find(
			BlockedPropertyBatch,
			{ caseId },
			{
				orderBy: { builtAt: QueryOrder.ASC, id: QueryOrder.ASC },
				lockMode: LockMode.PESSIMISTIC_WRITE,
			}
		);
		return { found, organizationId, batches };
	}

	private async unreleased(
		manager: EntityManager,
		caseId: string
	): Promise<CaseProperty> {
		const property = await this.caseProperty(manager, caseId);
		if (blockedPropertyStanding(property.batches).releasedAt !== null) {
			throw new ConflictException({
				code: BlockedPropertyErrorCode.ALREADY_RELEASED,
				message: 'The blocked property of this case was already released',
			});
		}
		return property;
	}

	private openBatch(
		batches: readonly BlockedPropertyBatch[],
		kind: BlockedPropertyBatchKind
	): BlockedPropertyBatch | undefined {
		return batches.find(
			(batch) => batch.executedAt === null && batch.kind === kind
		);
	}

	private async build(
		manager: EntityManager,
		found: SanctionsCase,
		kind: BlockedPropertyBatchKind,
		plan: {
			amounts: BlockedAmounts;
			safeAddress: Address;
			recipientAddress: Address | null;
			userId: string;
		}
	): Promise<BlockedPropertyBatch> {
		return manager.create(BlockedPropertyBatch, {
			id: randomUUID(),
			caseId: found.id,
			kind,
			earningsMicroUsd: plan.amounts.earnings.toString(),
			unpostedMicroUsd: plan.amounts.unposted.toString(),
			safeAddress: plan.safeAddress,
			recipientAddress: plan.recipientAddress,
			builtAt: await databaseNow(manager),
			builtByUserId: plan.userId,
			executedAt: null,
			executedTxHash: null,
		});
	}

	private async assertMarginCovers(
		manager: EntityManager,
		pending: BlockedAmounts
	): Promise<void> {
		const { freeMicroUsd, owedToHostsMicroUsd, blockedMicroUsd } =
			await this.margin.read(manager);
		const available =
			freeMicroUsd -
			owedToHostsMicroUsd -
			blockedMicroUsd +
			blockedTotal(pending);
		if (available >= blockedTotal(pending)) return;
		throw new ConflictException({
			code: BlockedPropertyErrorCode.MARGIN_INSUFFICIENT,
			message: `The payouts contract has ${available} micro-USD free for this transfer and ${blockedTotal(pending)} is needed; the rest would come out of money owed to other hosts or blocked for other sanctions cases`,
		});
	}

	private transfers(batch: BlockedPropertyBatch): UsdcTransfer[] {
		const amounts = batchAmounts(batch);
		const planned: (UsdcTransfer | null)[] =
			batch.kind === BlockedPropertyBatchKind.TRANSFER
				? [
						batch.recipientAddress && {
							to: batch.recipientAddress,
							amount: blockedTotal(amounts),
						},
					]
				: [
						batch.recipientAddress && {
							to: batch.recipientAddress,
							amount: amounts.earnings,
						},
						{
							to: configuredPayouts(this.config).contractAddress,
							amount: amounts.unposted,
						},
					];
		return planned.flatMap((transfer) =>
			transfer && transfer.amount > 0n ? transfer : []
		);
	}

	private safeBatch(batch: BlockedPropertyBatch): SafeTransactionBatch {
		const payouts = configuredPayouts(this.config);
		const usdc = this.config.get('settlement.usdcAddress');
		const total = blockedTotal(batchAmounts(batch));
		const transfer = batch.kind === BlockedPropertyBatchKind.TRANSFER;
		const calls: SafeBatchCall[] = [
			...(transfer
				? [
						{
							to: payouts.contractAddress,
							data: encodeFunctionData({
								abi: snapflowSupplierPayoutsAbi,
								functionName: 'withdrawMargin',
								args: [total],
							}),
						},
					]
				: []),
			...this.transfers(batch).map(({ to, amount }) => ({
				to: usdc,
				data: encodeFunctionData({
					abi: erc20Abi,
					functionName: 'transfer',
					args: [to, amount],
				}),
			})),
		];
		return safeTransactionBatch(
			payouts.chainId,
			batch.safeAddress,
			transfer
				? SANCTIONS_SAFE_BATCH.TRANSFER_NAME
				: SANCTIONS_SAFE_BATCH.RELEASE_NAME,
			transfer
				? `Move ${total} micro-USD of blocked host earnings (sanctions case ${batch.caseId}, batch ${batch.id}) to the Blocked Property Safe ${batch.recipientAddress}`
				: `Release ${total} micro-USD of blocked host earnings (sanctions case ${batch.caseId}, batch ${batch.id}): ${batch.earningsMicroUsd} to the payout wallet ${batch.recipientAddress ?? 'none'} and ${batch.unpostedMicroUsd} back to the payouts contract for normal posting`,
			calls,
			batch.builtAt
		);
	}

	private async receipt(transactionHash: Hash): Promise<TransactionReceipt> {
		try {
			return await this.client.getTransactionReceipt({
				hash: transactionHash,
			});
		} catch (error) {
			if (!(error instanceof TransactionReceiptNotFoundError)) throw error;
			throw new ConflictException({
				code: BlockedPropertyErrorCode.TRANSACTION_NOT_FOUND,
				message:
					'The chain has no mined transaction with this hash yet; try again once it is mined',
			});
		}
	}

	private assertExecuted(
		batch: BlockedPropertyBatch,
		receipt: TransactionReceipt
	): void {
		const usdc = this.config.get('settlement.usdcAddress');
		const moved = parseEventLogs({
			abi: erc20Abi,
			eventName: 'Transfer',
			logs: receipt.logs,
		}).filter(
			({ address, args }) =>
				isAddressEqual(address, usdc) &&
				isAddressEqual(args.from, batch.safeAddress)
		);
		const missing = this.transfers(batch).find(
			({ to, amount }) =>
				!moved.some(
					({ args }) => isAddressEqual(args.to, to) && args.value === amount
				)
		);
		if (receipt.status === 'success' && !missing) return;
		throw new ConflictException({
			code: BlockedPropertyErrorCode.TRANSACTION_MISMATCH,
			message: missing
				? `The transaction does not move ${missing.amount} micro-USD from ${batch.safeAddress} to ${missing.to} as the batch does`
				: 'The transaction reverted',
		});
	}

	private async assertMinedAfterBuild(
		batch: BlockedPropertyBatch,
		receipt: TransactionReceipt
	): Promise<void> {
		const { timestamp } = await this.client.getBlock({
			blockNumber: receipt.blockNumber,
		});
		const builtAtSeconds = BigInt(
			Math.floor(batch.builtAt.getTime() / MILLISECONDS_PER_SECOND)
		);
		if (timestamp >= builtAtSeconds) return;
		throw new ConflictException({
			code: BlockedPropertyErrorCode.TRANSACTION_MISMATCH,
			message: `The transaction was mined at ${new Date(Number(timestamp) * MILLISECONDS_PER_SECOND).toISOString()}, before this batch was built at ${batch.builtAt.toISOString()}; it cannot be the execution of this batch`,
		});
	}

	private blockedPropertySafe(): Address {
		const safe = this.config.get('sanctions.blockedPropertySafe');
		if (!safe) {
			throw new ConflictException({
				code: SanctionsCaseErrorCode.BLOCKED_PROPERTY_SAFE_UNSET,
				message: 'BLOCKED_PROPERTY_SAFE is not configured',
			});
		}
		return safe;
	}

	private batchNotFound(): NotFoundException {
		return new NotFoundException({
			code: BlockedPropertyErrorCode.BATCH_NOT_FOUND,
			message: 'This sanctions case has no blocked property batch with this id',
		});
	}

	private releaseRefused(message: string): ConflictException {
		return new ConflictException({
			code: SanctionsCaseErrorCode.RELEASE_NOT_ALLOWED,
			message,
		});
	}

	private transferPending(message: string): ConflictException {
		return new ConflictException({
			code: BlockedPropertyErrorCode.TRANSFER_PENDING,
			message,
		});
	}

	private reductionsPending(): ConflictException {
		return new ConflictException({
			code: BlockedPropertyErrorCode.REDUCTIONS_PENDING,
			message:
				'Earnings are still being taken back from the host lock on chain; try again once those transactions settle',
		});
	}

	private releasePending(): ConflictException {
		return new ConflictException({
			code: BlockedPropertyErrorCode.RELEASE_PENDING,
			message:
				'A release batch is open for this case; record it as executed or discard it first',
		});
	}
}
