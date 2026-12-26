/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { IsolationLevel } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Inject, Injectable, Logger } from '@nestjs/common';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import {
	type PayoutPin,
	snapflowSupplierPayoutsAbi,
} from '@snapflow/contracts/payouts';
import {
	type Address,
	isAddressEqual,
	type PublicClient,
	zeroAddress,
} from 'viem';
import { onChainLedgerBalances } from '../../../billing/queries/ledger-balance.query';
import { chunks } from '../../../common/utils/array-chunks.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { SETTLEMENT_RECONCILIATION } from '../../constants/escrow.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { EscrowAccount } from '../../entities/escrow/escrow-account.entity';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import { SettlementEvent } from '../../entities/events/settlement-event.entity';
import { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { BlockedPropertyBatch } from '../../entities/sanctions/blocked-property-batch.entity';
import { readyPayoutWallet } from '../../queries/payouts/payout-wallet.query';
import {
	configuredEscrow,
	configuredPayouts,
	settlementContracts,
} from '../../utils/escrow/escrow-identity.util';
import {
	escrowCustody,
	payoutsCustody,
	tokenBalance,
} from '../../utils/escrow/settlement-custody.util';
import {
	balanceDrifts,
	describeDrift,
	describePayoutPinDrift,
	type EscrowBalances,
	hasPayoutPin,
	heldBalance,
	type LedgerTotals,
	largestDrifts,
	ledgerTotals,
	type ProjectedEscrowAccount,
	type ProjectedSupplierAccount,
	payoutPinMatches,
	projectedBalances,
	RECONCILED_BALANCES,
	RECONCILED_LEDGER_ACCOUNTS,
	type SettlementDrift,
	SettlementTotal,
	settlementDrift,
} from '../../utils/escrow/settlement-reconciliation.util';
import { settlementEventEffect } from '../../utils/events/settlement-event-posting.util';
import { blockedPropertyCustody } from '../../utils/sanctions/blocked-property.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { SpendableMarginService } from '../earnings/spendable-margin.service';

interface SettlementSnapshot {
	blockNumber: bigint;
	accounts: ProjectedEscrowAccount[];
	suppliers: ProjectedSupplierAccount[];
	ledger: LedgerTotals;
}

@Injectable()
export class SettlementReconciliationService {
	private readonly logger = new Logger(SettlementReconciliationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly alerts: SettlementAlertService,
		private readonly margin: SpendableMarginService
	) {}

	async reconcileDue(): Promise<void> {
		const due = await this.locks.claim(
			SETTLEMENT_RECONCILIATION.CLAIM_KEY,
			SETTLEMENT_RECONCILIATION.CLAIM_SECONDS
		);
		if (!due) return;
		try {
			await this.reconcile();
			await this.alerts.clear(SettlementAlertKind.RECONCILIATION_FAILED);
		} catch (error) {
			await this.locks.releaseClaim(SETTLEMENT_RECONCILIATION.CLAIM_KEY);
			await this.alerts.raise(
				SettlementAlertKind.RECONCILIATION_FAILED,
				`The daily settlement reconciliation failed and will run again on the next schedule: ${errorMessage(error)}`
			);
			throw error;
		}
	}

	private async reconcile(): Promise<void> {
		const snapshot = await this.snapshot();
		if (!snapshot) return;
		const { blockNumber, accounts, suppliers, ledger } = snapshot;
		const drifts: SettlementDrift[] = [];
		let projectedHeld = 0n;
		for (const batch of chunks(
			accounts,
			SETTLEMENT_RECONCILIATION.ACCOUNTS_PER_MULTICALL
		)) {
			const onChain = await this.onChainAccounts(
				batch.map(({ address }) => address),
				blockNumber
			);
			batch.forEach((account, index) => {
				const projected = projectedBalances(account);
				projectedHeld += heldBalance(projected);
				drifts.push(
					...balanceDrifts(account.address, projected, onChain[index])
				);
			});
		}
		const pinDrifts = await this.payoutPinDrifts(suppliers, blockNumber);
		const usdc = this.config.get('settlement.usdcAddress');
		const [escrow, payouts] = await Promise.all([
			escrowCustody(
				this.client,
				this.config.get('settlement.escrowAddress'),
				usdc,
				blockNumber
			),
			payoutsCustody(
				this.client,
				this.config.get('settlement.supplierPayoutsAddress'),
				usdc,
				blockNumber
			),
		]);
		drifts.push(
			...settlementDrift(
				SettlementTotal.ESCROW_TOTAL_HELD,
				RECONCILED_BALANCES.join('+'),
				projectedHeld,
				escrow.owed
			),
			...(escrow.tokenBalance < escrow.owed
				? settlementDrift(
						SettlementTotal.ESCROW_TOKEN_BALANCE,
						SettlementTotal.ESCROW_TOTAL_HELD,
						escrow.owed,
						escrow.tokenBalance
					)
				: []),
			...settlementDrift(
				SettlementTotal.LEDGER_CUSTOMER_ESCROW,
				SettlementTotal.ESCROW_TOTAL_HELD,
				ledger.customerEscrow,
				escrow.owed
			),
			...settlementDrift(
				SettlementTotal.LEDGER_SUPPLIER_POSTED,
				SettlementTotal.PAYOUTS_OUTSTANDING,
				ledger.supplierPosted,
				payouts.owed
			),
			...settlementDrift(
				SettlementTotal.LEDGER_PAYOUTS_POOL,
				SettlementTotal.PAYOUTS_TOKEN_BALANCE,
				ledger.payoutsPool,
				payouts.tokenBalance
			)
		);
		const blockedSafe = this.config.get('sanctions.blockedPropertySafe');
		if (blockedSafe) {
			drifts.push(...(await this.blockedPropertyDrifts(blockedSafe, usdc)));
		}
		this.logger.log(
			`Reconciled ${accounts.length} escrow accounts and ${suppliers.length} supplier accounts at block ${blockNumber}: ${drifts.length + pinDrifts.length} differences, ${MicroUsd.of(escrow.owed).toUsd()} USDC held for customers, ${MicroUsd.of(payouts.owed).toUsd()} USDC owed to hosts.${blockedSafe ? '' : ' The Blocked Property Safe is not checked because no address is configured.'}`
		);
		await this.alertUnapprovedPayoutChanges(suppliers);
		await this.alertHostFundsShort();
		if (drifts.length === 0 && pinDrifts.length === 0) {
			await this.alerts.clear(SettlementAlertKind.LEDGER_DRIFT);
			return;
		}
		await this.alerts.raise(
			SettlementAlertKind.LEDGER_DRIFT,
			[
				`The settlement projection and ledger differ from the chain at block ${blockNumber} in ${drifts.length} balances and ${pinDrifts.length} payout pins. Nothing was corrected; the largest are:`,
				...largestDrifts(drifts, SETTLEMENT_RECONCILIATION.REPORTED_DRIFTS).map(
					describeDrift
				),
				...pinDrifts.slice(0, SETTLEMENT_RECONCILIATION.REPORTED_DRIFTS),
			].join('\n')
		);
	}

	private async blockedPropertyDrifts(
		blockedSafe: Address,
		usdc: Address
	): Promise<SettlementDrift[]> {
		const batches = await this.entityManager.fork().find(
			BlockedPropertyBatch,
			{},
			{
				fields: ['kind', 'executedAt', 'earningsMicroUsd', 'unpostedMicroUsd'],
			}
		);
		const { atLeast, atMost } = blockedPropertyCustody(batches);
		const balance = await tokenBalance(this.client, usdc, blockedSafe);
		if (balance < atLeast) {
			return settlementDrift(
				SettlementTotal.BLOCKED_PROPERTY_SAFE_BALANCE,
				SettlementTotal.BLOCKED_PROPERTY_RECORDED_SHORT,
				atLeast,
				balance
			);
		}
		return balance > atMost
			? settlementDrift(
					SettlementTotal.BLOCKED_PROPERTY_SAFE_BALANCE,
					SettlementTotal.BLOCKED_PROPERTY_RECORDED_SURPLUS,
					atMost,
					balance
				)
			: [];
	}

	private async payoutPinDrifts(
		suppliers: readonly ProjectedSupplierAccount[],
		blockNumber: bigint
	): Promise<string[]> {
		const drifts: string[] = [];
		for (const batch of chunks(
			suppliers,
			SETTLEMENT_RECONCILIATION.ACCOUNTS_PER_MULTICALL
		)) {
			const pins = await this.onChainPayoutPins(
				batch.map(({ hostAddress }) => hostAddress),
				blockNumber
			);
			batch.forEach((supplier, index) => {
				const pin = pins[index];
				if (
					(hasPayoutPin(supplier) ||
						!isAddressEqual(pin.current, zeroAddress)) &&
					!payoutPinMatches(supplier, pin)
				) {
					drifts.push(describePayoutPinDrift(supplier, pin));
				}
			});
		}
		return drifts;
	}

	private async alertHostFundsShort(): Promise<void> {
		const { freeMicroUsd, owedToHostsMicroUsd, blockedMicroUsd } =
			await this.margin.read(this.entityManager.fork());
		const reserved = owedToHostsMicroUsd + blockedMicroUsd;
		if (reserved <= freeMicroUsd) {
			await this.alerts.clear(SettlementAlertKind.HOST_FUNDS_SHORT);
			return;
		}
		await this.alerts.raise(
			SettlementAlertKind.HOST_FUNDS_SHORT,
			`Hosts are owed ${MicroUsd.of(owedToHostsMicroUsd).toUsd()} USDC that was collected and is not posted yet and ${MicroUsd.of(blockedMicroUsd).toUsd()} USDC of blocked host earnings wait for their transfer to the Blocked Property Safe, but the payouts contract holds only ${MicroUsd.of(freeMicroUsd).toUsd()} USDC above posted earnings. The difference of ${MicroUsd.of(reserved - freeMicroUsd).toUsd()} USDC was spent as margin and must be returned to the payouts contract before those earnings can be posted or transferred.`
		);
	}

	private async alertUnapprovedPayoutChanges(
		suppliers: readonly ProjectedSupplierAccount[]
	): Promise<void> {
		const manager = this.entityManager.fork();
		const unapproved: string[] = [];
		for (const supplier of suppliers) {
			if (supplier.pendingPayoutAddress === null) continue;
			const wallet = supplier.hostOrganizationId
				? await readyPayoutWallet(manager, supplier.hostOrganizationId)
				: null;
			if (
				wallet === null ||
				!isAddressEqual(wallet, supplier.pendingPayoutAddress)
			) {
				unapproved.push(
					`${supplier.hostAddress} -> ${supplier.pendingPayoutAddress} at ${supplier.pendingEffectiveAt?.toISOString()}`
				);
			}
		}
		if (unapproved.length === 0) {
			await this.alerts.clear(SettlementAlertKind.PAYOUT_CHANGE_UNAPPROVED);
			return;
		}
		await this.alerts.raise(
			SettlementAlertKind.PAYOUT_CHANGE_UNAPPROVED,
			[
				`${unapproved.length} host keys scheduled a payout address change to an address that is not their organization's payout wallet; the current payout address can cancel it before it takes effect:`,
				...unapproved.slice(0, SETTLEMENT_RECONCILIATION.REPORTED_DRIFTS),
			].join('\n')
		);
	}

	private snapshot(): Promise<SettlementSnapshot | null> {
		const escrow = configuredEscrow(this.config);
		const payouts = configuredPayouts(this.config);
		const contracts = settlementContracts(this.config);
		return this.entityManager.fork().transactional(
			async (manager) => {
				const cursors = await manager.find(SettlementChainCursor, {
					chainId: escrow.chainId,
					contractAddress: {
						$in: contracts.map(({ contractAddress }) => contractAddress),
					},
				});
				if (cursors.length < contracts.length) return null;
				const blockNumber = BigInt(
					Math.min(...cursors.map(({ lastIndexedBlock }) => lastIndexedBlock))
				);
				const [accounts, suppliers, posted, unprocessed] = await Promise.all([
					manager.find(EscrowAccount, escrow, {
						fields: ['address', ...RECONCILED_BALANCES],
						orderBy: { address: 'ASC' },
					}),
					manager.find(SupplierAccount, payouts, {
						fields: [
							'hostAddress',
							'hostOrganizationId',
							'payoutAddress',
							'pendingPayoutAddress',
							'pendingEffectiveAt',
						],
						orderBy: { hostAddress: 'ASC' },
					}),
					onChainLedgerBalances(
						manager,
						RECONCILED_LEDGER_ACCOUNTS,
						blockNumber
					),
					manager.find(SettlementEvent, {
						chainId: escrow.chainId,
						processedAt: null,
						blockNumber: { $lte: Number(blockNumber) },
					}),
				]);
				return {
					blockNumber,
					accounts,
					suppliers,
					ledger: ledgerTotals(
						posted,
						unprocessed.flatMap((event) => {
							const effect = settlementEventEffect(event);
							return effect ? [effect] : [];
						})
					),
				};
			},
			{ isolationLevel: IsolationLevel.REPEATABLE_READ, readOnly: true }
		);
	}

	private multicallOptions(blockNumber: bigint) {
		return {
			allowFailure: false,
			blockNumber,
			deployless: this.client.chain?.contracts?.multicall3 === undefined,
		} as const;
	}

	private async onChainAccounts(
		addresses: readonly Address[],
		blockNumber: bigint
	): Promise<EscrowBalances[]> {
		const escrow = {
			address: this.config.get('settlement.escrowAddress'),
			abi: snapflowEscrowAbi,
		} as const;
		const accounts = await this.client.multicall({
			...this.multicallOptions(blockNumber),
			contracts: addresses.map(
				(account) =>
					({ ...escrow, functionName: 'accountOf', args: [account] }) as const
			),
		});
		return accounts.map((account) => ({
			freeMicroUsd: account.free,
			pendingMicroUsd: account.pending,
		}));
	}

	private onChainPayoutPins(
		hosts: readonly Address[],
		blockNumber: bigint
	): Promise<PayoutPin[]> {
		const payouts = {
			address: this.config.get('settlement.supplierPayoutsAddress'),
			abi: snapflowSupplierPayoutsAbi,
		} as const;
		return this.client.multicall({
			...this.multicallOptions(blockNumber),
			contracts: hosts.map(
				(host) =>
					({ ...payouts, functionName: 'payoutOf', args: [host] }) as const
			),
		});
	}
}
