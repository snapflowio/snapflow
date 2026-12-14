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
import { ConflictException, Inject, Injectable, Logger } from '@nestjs/common';
import {
	type Address,
	type Hash,
	type PublicClient,
	type TransactionReceipt,
	TransactionReceiptNotFoundError,
} from 'viem';
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import { PAYMENT_CHANNEL_REFUND_TRANSFER_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { isUniqueViolation } from '../../../common/utils/error/database-error.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	PAYMENT_CHANNEL_REFUND,
	SettlementErrorCode,
} from '../../constants/payment-channel.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import {
	type PaymentChannelRefundDto,
	type RecordPaymentChannelRefundDto,
	type RefundDueDto,
	toPaymentChannelRefundDto,
	toRefundDueDto,
} from '../../dto/payment-channel-refund.dto';
import { PaymentChannel } from '../../entities/payment-channel.entity';
import { PaymentChannelCharge } from '../../entities/payment-channel-charge.entity';
import { PaymentChannelRefund } from '../../entities/payment-channel-refund.entity';
import { PaymentChannelNotFoundException } from '../../exceptions/payment-channel-not-found.exception';
import { refundTransferRecorded } from '../../queries/refund-transfer-recorded.query';
import { dustRefundsDue, refundsDue } from '../../queries/refunds-due.query';
import { refundDue } from '../../utils/channels/channel-charge.util';
import {
	channelRefundPosting,
	channelRefundWriteOffPosting,
} from '../../utils/channels/channel-refund-posting.util';
import { usdcTransferred } from '../../utils/channels/refund-transfer.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { normalizedTransactionHash } from '../../utils/escrow/settlement-transaction-hash.util';
import { EscrowTermsService } from '../chain/escrow-terms.service';

function metered(
	charges: readonly Pick<PaymentChannelCharge, 'settledAt'>[]
): boolean {
	return (
		charges.length > 0 && charges.every(({ settledAt }) => settledAt !== null)
	);
}

function refundNotDue(): ConflictException {
	return new ConflictException({
		code: SettlementErrorCode.REFUND_NOT_DUE,
		message: `The payment channel owes no refund: its charges are still being metered, it was already refunded, or it owes less than ${PAYMENT_CHANNEL_REFUND.DUST_MICRO_USD} micro-USD, which is written off instead`,
	});
}

function refundAmountChanged(dueMicroUsd: bigint): ConflictException {
	return new ConflictException({
		code: SettlementErrorCode.REFUND_AMOUNT_CHANGED,
		message: `The payment channel now owes ${dueMicroUsd} micro-USD, not the amount submitted; reload the refunds and record the transaction against the current amount`,
	});
}

function refundTransferUnverified(message: string): ConflictException {
	return new ConflictException({
		code: SettlementErrorCode.REFUND_TRANSFER_UNVERIFIED,
		message,
	});
}

@Injectable()
export class PaymentChannelRefundService {
	private readonly logger = new Logger(PaymentChannelRefundService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly ledger: BillingLedgerService,
		private readonly escrowTerms: EscrowTermsService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	async due(): Promise<RefundDueDto[]> {
		const due = await refundsDue(
			this.entityManager.fork(),
			configuredEscrow(this.config)
		);
		return due.map((refund) => toRefundDueDto(refund));
	}

	async writeOffDust(): Promise<void> {
		const dust = await dustRefundsDue(
			this.entityManager.fork(),
			configuredEscrow(this.config)
		);
		for (const { paymentChannelId } of dust) {
			await this.writeOff(paymentChannelId);
		}
	}

	private async writeOff(paymentChannelId: string): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const channel = await manager.findOneOrFail(
				PaymentChannel,
				{ ...configuredEscrow(this.config), id: paymentChannelId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			const charges = await manager.find(PaymentChannelCharge, {
				paymentChannelId,
			});
			const amount = refundDue(channel, charges);
			if (
				!metered(charges) ||
				amount === 0n ||
				amount >= PAYMENT_CHANNEL_REFUND.DUST_MICRO_USD
			) {
				return;
			}
			channel.refundedMicroUsd = (
				microUsd(channel.refundedMicroUsd) + amount
			).toString();
			await this.ledger.post(
				manager,
				channelRefundWriteOffPosting(channel, {
					amount: MicroUsd.of(amount),
					effectiveAt: await databaseNow(manager),
				})
			);
			this.logger.log(
				`Wrote off the ${amount} micro-USD dust refund of payment channel ${paymentChannelId} as platform revenue`
			);
		});
	}

	async record(
		paymentChannelId: string,
		userId: string,
		input: RecordPaymentChannelRefundDto
	): Promise<PaymentChannelRefundDto> {
		const transactionHash = normalizedTransactionHash(input.transactionHash);
		const receipt = await this.receipt(transactionHash);
		try {
			return await this.entityManager.fork().transactional(async (manager) => {
				const channel = await manager.findOne(
					PaymentChannel,
					{ ...configuredEscrow(this.config), id: paymentChannelId },
					{ lockMode: LockMode.PESSIMISTIC_WRITE }
				);
				if (!channel) throw new PaymentChannelNotFoundException();
				const charges = await manager.find(PaymentChannelCharge, {
					paymentChannelId,
				});
				const amount = refundDue(channel, charges);
				if (
					!metered(charges) ||
					amount < PAYMENT_CHANNEL_REFUND.DUST_MICRO_USD
				) {
					throw refundNotDue();
				}
				if (amount !== microUsd(input.dueMicroUsd)) {
					throw refundAmountChanged(amount);
				}
				await this.assertTransferCovers(
					manager,
					receipt,
					channel.customerAddress,
					amount
				);
				channel.refundedMicroUsd = (
					microUsd(channel.refundedMicroUsd) + amount
				).toString();
				const refund = manager.create(PaymentChannelRefund, {
					paymentChannelId,
					amountMicroUsd: amount.toString(),
					transactionHash,
					refundedByUserId: userId,
				});
				await manager.flush();
				await this.ledger.post(manager, channelRefundPosting(channel, refund));
				return toPaymentChannelRefundDto(refund);
			});
		} catch (error) {
			if (!isUniqueViolation(error)) throw error;
			throw new ConflictException({
				code: SettlementErrorCode.REFUND_ALREADY_RECORDED,
				message:
					'A refund with this transaction hash is already recorded for this payment channel',
			});
		}
	}

	private async receipt(transactionHash: Hash): Promise<TransactionReceipt> {
		try {
			return await this.client.getTransactionReceipt({ hash: transactionHash });
		} catch (error) {
			if (!(error instanceof TransactionReceiptNotFoundError)) throw error;
			throw refundTransferUnverified(
				`Transaction ${transactionHash} has no receipt on the settlement chain; wait until it is mined, then record it again`
			);
		}
	}

	private async assertTransferCovers(
		manager: EntityManager,
		receipt: TransactionReceipt,
		recipient: Address,
		amount: bigint
	): Promise<void> {
		await lockAdvisoryKey(
			manager,
			receipt.transactionHash,
			PAYMENT_CHANNEL_REFUND_TRANSFER_LOCK_NAMESPACE
		);
		const { feeReceiver } = await this.escrowTerms.governed();
		const transferred = usdcTransferred(
			receipt,
			this.config.get('settlement.usdcAddress'),
			{ sender: feeReceiver, recipient }
		);
		const recorded = await refundTransferRecorded(
			manager,
			receipt.transactionHash,
			recipient
		);
		if (transferred - recorded < amount) {
			throw refundTransferUnverified(
				`Transaction ${receipt.transactionHash} moved ${transferred - recorded} unrecorded micro-USD of USDC from the fee receiver ${feeReceiver} to ${recipient}, less than the ${amount} due; refunds are paid from the fee receiver`
			);
		}
	}
}
