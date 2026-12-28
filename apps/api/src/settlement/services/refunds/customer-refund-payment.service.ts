/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { isAddressEqual } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { CUSTOMER_REFUND_PAYMENT } from '../../constants/earnings.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { SettlementChainCursor } from '../../entities/escrow/settlement-chain-cursor.entity';
import { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import { CustomerRefundRemedy } from '../../enums/refunds/customer-refund-remedy.enum';
import { CustomerRefundStatus } from '../../enums/refunds/customer-refund-status.enum';
import { organizationsWithOpenSanctionsCase } from '../../queries/sanctions/open-sanctions-case.query';
import { teamWalletAddress } from '../../queries/wallets/team-wallet-owners.query';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import { carriesRefundReference } from '../../utils/refunds/refund-reference.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { RefundPaidService } from './refund-paid.service';
import { RefundReinstatementService } from './refund-reinstatement.service';
import {
	type TreasuryTransfer,
	TreasuryTransferReaderService,
} from './treasury-transfer-reader.service';

const PAYABLE_STATUSES = [
	CustomerRefundStatus.AWAITING_TREASURY,
	CustomerRefundStatus.CANCELLED,
];

interface Detection {
	reinstated: CustomerRefund[];
	unmatched: TreasuryTransfer[];
}

@Injectable()
export class CustomerRefundPaymentService {
	private readonly logger = new Logger(CustomerRefundPaymentService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly paid: RefundPaidService,
		private readonly treasury: TreasuryTransferReaderService,
		private readonly reinstatement: RefundReinstatementService,
		private readonly alerts: SettlementAlertService
	) {}

	async detectDue(): Promise<void> {
		if (
			!(await this.locks.claim(
				CUSTOMER_REFUND_PAYMENT.CLAIM_KEY,
				CUSTOMER_REFUND_PAYMENT.INTERVAL_SECONDS
			))
		) {
			return;
		}
		await this.detect();
		await this.alertAwaiting();
	}

	private async detect(): Promise<void> {
		const manager = this.entityManager.fork();
		const indexed = await manager.findOne(
			SettlementChainCursor,
			configuredPayouts(this.config)
		);
		if (!indexed) return;
		const fromBlock = await this.treasury.firstUnscannedBlock(manager);
		const toBlock = BigInt(indexed.lastIndexedBlock);
		if (fromBlock > toBlock) return;
		const payable = await manager.count(CustomerRefund, {
			status: { $in: PAYABLE_STATUSES },
			remedy: CustomerRefundRemedy.REFUND,
		});
		const transfers =
			payable > 0 ? await this.treasury.transfers(fromBlock, toBlock) : [];
		await manager.transactional(async (transaction) => {
			const outcome: Detection = { reinstated: [], unmatched: [] };
			for (const transfer of transfers) {
				await this.match(transaction, transfer, outcome);
			}
			await transaction.upsert(SettlementChainCursor, {
				...this.treasury.cursor,
				lastIndexedBlock: Number(toBlock),
			});
			await this.recordAlerts(transaction, outcome);
		});
	}

	private async recordAlerts(
		manager: EntityManager,
		{ reinstated, unmatched }: Detection
	): Promise<void> {
		for (const refund of reinstated) {
			await this.alerts.record(
				manager,
				SettlementAlertKind.REFUND_PAID_AFTER_CANCEL,
				`Cancelled customer refund ${refund.id} of ${refund.amountMicroUsd} micro-USD was paid by treasury transaction ${refund.treasuryTxHash} after it was cancelled; it is booked as paid again, with ${refund.hostReductionMicroUsd} micro-USD taken back from hosts and ${refund.marginMicroUsd} micro-USD from the margin`,
				refund.id
			);
		}
		for (const transfer of unmatched) {
			await this.alerts.record(
				manager,
				SettlementAlertKind.REFUND_PAYMENT_UNMATCHED,
				`Treasury transaction ${transfer.transactionHash} sent ${transfer.value} micro-USD to team wallet ${transfer.to}, the amount of a refund that waits for the treasury or was cancelled, but it does not carry the reference of any such refund; it was not booked as a refund payment. Refunds are paid with the Safe batch of the refund, which carries the reference.`,
				transfer.transactionHash
			);
		}
	}

	private async match(
		manager: EntityManager,
		transfer: TreasuryTransfer,
		outcome: Detection
	): Promise<void> {
		const payable = await this.payable(manager, transfer);
		if (payable.length === 0) return;
		const input = await this.treasury.input(transfer.transactionHash);
		const refund = payable.find(({ id }) => carriesRefundReference(input, id));
		if (!refund) {
			outcome.unmatched.push(transfer);
			return;
		}
		const now = await databaseNow(manager);
		const payment = {
			transactionHash: transfer.transactionHash,
			recipientAddress: transfer.to,
		};
		if (refund.status === CustomerRefundStatus.CANCELLED) {
			await this.reinstatement.reinstate(manager, refund, payment, now);
			outcome.reinstated.push(refund);
			return;
		}
		await this.paid.record(manager, refund, payment, now);
		this.logger.log(
			`Customer refund ${refund.id} was paid by treasury transaction ${transfer.transactionHash}`
		);
	}

	private async payable(
		manager: EntityManager,
		transfer: TreasuryTransfer
	): Promise<CustomerRefund[]> {
		const candidates = await manager.find(
			CustomerRefund,
			{
				status: { $in: PAYABLE_STATUSES },
				remedy: CustomerRefundRemedy.REFUND,
				amountMicroUsd: transfer.value.toString(),
			},
			{
				orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC },
				lockMode: LockMode.PESSIMISTIC_WRITE,
			}
		);
		const escrow = configuredEscrow(this.config);
		const payable: CustomerRefund[] = [];
		for (const refund of candidates) {
			const teamSafe = await teamWalletAddress(
				manager,
				escrow,
				refund.customerOrganizationId
			);
			if (teamSafe && isAddressEqual(teamSafe, transfer.to)) {
				payable.push(refund);
			}
		}
		return payable;
	}

	private async alertAwaiting(): Promise<void> {
		const manager = this.entityManager.fork();
		const awaiting = await manager.find(
			CustomerRefund,
			{ status: CustomerRefundStatus.AWAITING_TREASURY },
			{
				fields: ['id', 'customerOrganizationId', 'amountMicroUsd', 'createdAt'],
				orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC },
			}
		);
		const sanctioned = await organizationsWithOpenSanctionsCase(manager, [
			...new Set(awaiting.map((refund) => refund.customerOrganizationId)),
		]);
		const overdueBefore = new Date(
			(await databaseNow(manager)).getTime() -
				CUSTOMER_REFUND_PAYMENT.AWAITING_ALERT_SECONDS * MILLISECONDS_PER_SECOND
		);
		let overdue = 0;
		const awaitingSanctioned: string[] = [];
		for (const refund of awaiting) {
			if (sanctioned.has(refund.customerOrganizationId)) {
				awaitingSanctioned.push(refund.id);
				await this.alerts.raise(
					SettlementAlertKind.REFUND_AWAITING_SANCTIONED,
					`Customer refund ${refund.id} of ${refund.amountMicroUsd} micro-USD waits for the treasury Safe, and its team ${refund.customerOrganizationId} now has an open sanctions case. Do not pay it: reject its batch on the Safe, then cancel the refund.`,
					refund.id
				);
			} else if (refund.createdAt < overdueBefore) {
				overdue += 1;
			}
		}
		await this.alerts.settle(
			SettlementAlertKind.REFUND_AWAITING_SANCTIONED,
			awaitingSanctioned
		);
		if (overdue === 0) {
			await this.alerts.clear(SettlementAlertKind.REFUNDS_DUE);
			return;
		}
		await this.alerts.raise(
			SettlementAlertKind.REFUNDS_DUE,
			`${overdue} customer refunds have waited more than ${CUSTOMER_REFUND_PAYMENT.AWAITING_ALERT_SECONDS} seconds for the treasury Safe to pay them`
		);
	}
}
