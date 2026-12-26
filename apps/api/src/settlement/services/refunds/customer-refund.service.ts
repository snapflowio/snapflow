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
	BadRequestException,
	ConflictException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import { type Address, encodeFunctionData, erc20Abi } from 'viem';
import { findCursorPage } from '../../../common/utils/pagination/cursor-page.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	HOST_FUNDED_REFUND_REDUCTIONS,
	RefundErrorCode,
	SAFE_REFUND_BATCH,
} from '../../constants/earnings.constants';
import {
	type CancelCustomerRefundDto,
	type CreateCustomerRefundDto,
	type CustomerRefundDto,
	type CustomerRefundPageDto,
	type ListCustomerRefundsQueryDto,
	toCustomerRefundDto,
} from '../../dto/refunds/customer-refund.dto';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { CustomerRefund } from '../../entities/refunds/customer-refund.entity';
import { CustomerRefundLine } from '../../entities/refunds/customer-refund-line.entity';
import { ChargeKind } from '../../enums/channels/charge-kind.enum';
import { CustomerRefundRemedy } from '../../enums/refunds/customer-refund-remedy.enum';
import { CustomerRefundStatus } from '../../enums/refunds/customer-refund-status.enum';
import { lockEarningsPlan } from '../../queries/earnings/earnings-plan-lock.query';
import { hasOpenSanctionsCase } from '../../queries/sanctions/open-sanctions-case.query';
import { teamWalletAddress } from '../../queries/wallets/team-wallet-owners.query';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import { lockMarginSpend } from '../../utils/escrow/escrow-lock.util';
import {
	marginCovers,
	planRefund,
	refundableMicroUsd,
} from '../../utils/refunds/customer-refund-plan.util';
import {
	createRefundLines,
	plannedRefundTaxes,
	refundableCharge,
} from '../../utils/refunds/customer-refund-record.util';
import { withRefundReference } from '../../utils/refunds/refund-reference.util';
import { safeTransactionBatch } from '../../utils/safe/safe-transaction-batch.util';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { PaymentChannelService } from '../channels/payment-channel.service';
import { ChargeCoverageService } from '../collection/charge-coverage.service';
import { SpendableMarginService } from '../earnings/spendable-margin.service';
import { RefundHostRecoveryService } from './refund-host-recovery.service';
import { CREDITED_TO_BALANCE, RefundPaidService } from './refund-paid.service';
import { TreasuryTransferReaderService } from './treasury-transfer-reader.service';

const NOT_UNBILLED = '0';

@Injectable()
export class CustomerRefundService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly paid: RefundPaidService,
		private readonly terms: SettlementTermsService,
		private readonly channels: PaymentChannelService,
		private readonly coverage: ChargeCoverageService,
		private readonly recovery: RefundHostRecoveryService,
		private readonly margin: SpendableMarginService,
		private readonly treasury: TreasuryTransferReaderService
	) {}

	async list(
		query: ListCustomerRefundsQueryDto
	): Promise<CustomerRefundPageDto> {
		const manager = this.entityManager.fork();
		const page = await findCursorPage(manager, CustomerRefund, {
			where: {
				...(query.organizationId
					? { customerOrganizationId: query.organizationId }
					: {}),
				...(query.status ? { status: query.status } : {}),
			},
			orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC },
			cursor: query.cursor,
			limit: query.limit,
		});
		const lines = await manager.find(
			CustomerRefundLine,
			{ customerRefundId: { $in: page.items.map(({ id }) => id) } },
			{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
		);
		return {
			items: page.items.map((refund) =>
				toCustomerRefundDto(
					refund,
					lines.filter(({ customerRefundId }) => customerRefundId === refund.id)
				)
			),
			nextCursor: page.nextCursor,
		};
	}

	async create(
		manager: EntityManager,
		input: CreateCustomerRefundDto,
		userId: string
	): Promise<CustomerRefundDto> {
		const reductionReason = HOST_FUNDED_REFUND_REDUCTIONS.get(input.reason);
		const charges = await this.charges(
			manager,
			input,
			reductionReason !== undefined
		);
		const refundable = charges.map(refundableCharge);
		const availableMicroUsd = refundable.reduce(
			(total, charge) => total + refundableMicroUsd(charge),
			0n
		);
		const amountMicroUsd =
			input.amountMicroUsd === undefined
				? availableMicroUsd
				: BigInt(input.amountMicroUsd);
		if (input.chargeIds && amountMicroUsd > availableMicroUsd) {
			throw new BadRequestException({
				code: RefundErrorCode.REFUND_EXCEEDS_CHARGES,
				message: `The refund of ${amountMicroUsd} micro-USD is more than the ${availableMicroUsd} micro-USD that were collected for the charges and not refunded yet`,
			});
		}
		if (amountMicroUsd <= 0n) {
			throw new BadRequestException({
				code: RefundErrorCode.REFUND_AMOUNT_REQUIRED,
				message:
					'Nothing collected for the charges is left to refund; name an amount to refund',
			});
		}
		const plan = planRefund(
			refundable,
			amountMicroUsd,
			reductionReason !== undefined
		);
		await this.recovery.guard(manager, {
			chargeIds: plan.lines
				.filter(
					(line) => line.supplyReleasedMicroUsd + line.reclaimedMicroUsd > 0n
				)
				.map(({ chargeId }) => chargeId),
			hostOffsetIds: [],
		});
		const teamSafe =
			input.remedy === CustomerRefundRemedy.REFUND
				? await this.teamSafe(manager, input.organizationId)
				: null;
		const now = await databaseNow(manager);
		const consumptionTaxes = await plannedRefundTaxes(
			manager,
			input.organizationId,
			amountMicroUsd,
			plan.lines,
			now
		);
		const refund = manager.create(CustomerRefund, {
			id: randomUUID(),
			customerOrganizationId: input.organizationId,
			chargeIds: input.chargeIds ?? [],
			amountMicroUsd: amountMicroUsd.toString(),
			reason: input.reason,
			remedy: input.remedy,
			hostReductionMicroUsd: plan.hostMicroUsd.toString(),
			marginMicroUsd: plan.marginMicroUsd.toString(),
			unbilledMicroUsd: NOT_UNBILLED,
			consumptionTaxes,
			status: CustomerRefundStatus.AWAITING_TREASURY,
			safeTransactionJson: null,
			treasuryTxHash: null,
			note: input.note,
			requestedByUserId: userId,
			createdAt: now,
			paidAt: null,
		});
		const lines = createRefundLines(manager, refund.id, plan.lines, now);
		const lockedMicroUsd = await this.recovery.take(
			manager,
			refund,
			reductionReason === undefined
				? null
				: { reason: reductionReason, createdByUserId: userId },
			new Map(charges.map((charge) => [charge.id, charge])),
			lines,
			now
		);
		await this.assertMarginCovers(manager, refund, lockedMicroUsd);
		if (teamSafe === null) {
			await this.credit(manager, refund, now);
		} else {
			refund.safeTransactionJson = await this.refundBatch(
				refund,
				teamSafe,
				now
			);
		}
		await manager.flush();
		return toCustomerRefundDto(refund, lines);
	}

	cancel(
		id: string,
		input: CancelCustomerRefundDto
	): Promise<CustomerRefundDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			const refund = await manager.findOne(
				CustomerRefund,
				{ id },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!refund) {
				throw new NotFoundException({
					code: RefundErrorCode.REFUND_NOT_FOUND,
					message: 'Customer refund not found',
				});
			}
			if (refund.status !== CustomerRefundStatus.AWAITING_TREASURY) {
				throw new ConflictException({
					code: RefundErrorCode.REFUND_NOT_CANCELLABLE,
					message: `A ${refund.status} refund can not be cancelled; only refunds awaiting the treasury can`,
				});
			}
			await this.assertBatchDead(input.safeNonce);
			await this.assertUnpaid(manager, refund);
			await this.lockChannels(manager, refund.customerOrganizationId);
			await this.recovery.giveBack(manager, refund, await databaseNow(manager));
			refund.status = CustomerRefundStatus.CANCELLED;
			await manager.flush();
			return toCustomerRefundDto(
				refund,
				await manager.find(
					CustomerRefundLine,
					{ customerRefundId: refund.id },
					{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
				)
			);
		});
	}

	private async assertBatchDead(safeNonce: number | null): Promise<void> {
		if (safeNonce === null) return;
		const nextNonce = await this.treasury.safeNonce();
		if (nextNonce > BigInt(safeNonce)) return;
		throw new ConflictException({
			code: RefundErrorCode.REFUND_BATCH_PENDING,
			message: `The treasury Safe is at nonce ${nextNonce}, so the refund batch proposed with nonce ${safeNonce} can still be executed; execute a rejection for nonce ${safeNonce} on the Safe, then cancel the refund again`,
		});
	}

	private async assertUnpaid(
		manager: EntityManager,
		refund: CustomerRefund
	): Promise<void> {
		const transfer = await this.treasury.payment(
			manager,
			refund,
			await this.treasury.unscanned(manager)
		);
		if (!transfer) return;
		throw new ConflictException({
			code: RefundErrorCode.REFUND_NOT_CANCELLABLE,
			message: `The treasury paid this refund in transaction ${transfer.transactionHash}; it is booked as paid when the payment check runs and can not be cancelled`,
		});
	}

	private lockChannels(
		manager: EntityManager,
		organizationId: string
	): Promise<Pick<PaymentChannel, 'id'>[]> {
		return manager.find(
			PaymentChannel,
			{
				...configuredEscrow(this.config),
				customerOrganizationId: organizationId,
			},
			{
				fields: ['id'],
				orderBy: { id: QueryOrder.ASC },
				lockMode: LockMode.PESSIMISTIC_WRITE,
			}
		);
	}

	private async charges(
		manager: EntityManager,
		input: CreateCustomerRefundDto,
		hostFunded: boolean
	): Promise<PaymentChannelCharge[]> {
		const channels = await this.lockChannels(manager, input.organizationId);
		if (!input.chargeIds) return [];
		if (hostFunded) await lockEarningsPlan(manager);
		const charges = await manager.find(
			PaymentChannelCharge,
			{
				id: { $in: input.chargeIds },
				paymentChannelId: { $in: channels.map(({ id }) => id) },
			},
			{
				orderBy: { startedAt: QueryOrder.ASC, id: QueryOrder.ASC },
				lockMode: LockMode.PESSIMISTIC_WRITE,
			}
		);
		if (charges.length !== new Set(input.chargeIds).size) {
			throw new NotFoundException({
				code: RefundErrorCode.CHARGES_NOT_FOUND,
				message: "Some charges are not this team's payment channel charges",
			});
		}
		return charges;
	}

	private async teamSafe(
		manager: EntityManager,
		organizationId: string
	): Promise<Address> {
		if (await hasOpenSanctionsCase(manager, organizationId)) {
			throw new ConflictException({
				code: RefundErrorCode.REFUND_SANCTIONS_CASE,
				message:
					'The team has an open sanctions case, so no refund is paid out to its wallet until the case is closed',
			});
		}
		const teamSafe = await teamWalletAddress(
			manager,
			configuredEscrow(this.config),
			organizationId
		);
		if (!teamSafe) {
			throw new ConflictException({
				code: RefundErrorCode.TEAM_WALLET_REQUIRED,
				message: 'The team has no Snapflow wallet to receive the refund',
			});
		}
		return teamSafe;
	}

	private async assertMarginCovers(
		manager: EntityManager,
		refund: CustomerRefund,
		lockedMicroUsd: bigint
	): Promise<void> {
		await lockMarginSpend(manager, configuredPayouts(this.config));
		const margin = await this.margin.read(manager, refund.id);
		if (
			marginCovers(
				microUsd(refund.amountMicroUsd),
				lockedMicroUsd,
				margin.spendableMicroUsd
			)
		) {
			return;
		}
		throw new ConflictException({
			code: RefundErrorCode.MARGIN_INSUFFICIENT,
			message: `The payouts contract has ${margin.spendableMicroUsd} micro-USD of spendable margin (${margin.freeMicroUsd} free, less ${margin.owedToHostsMicroUsd} collected and still owed to hosts, ${margin.blockedMicroUsd} blocked for sanctions cases, ${margin.consumptionTaxMicroUsd} of VAT not paid to the tax authority yet, ${margin.refundsPendingMicroUsd} of other refunds waiting for the treasury and ${margin.prepaidMicroUsd} of credits and claims the teams have not used yet), too little to fund this refund or credit after the ${lockedMicroUsd} micro-USD taken back from locked host earnings`,
		});
	}

	private async credit(
		manager: EntityManager,
		refund: CustomerRefund,
		now: Date
	): Promise<void> {
		const charge = await this.channels.recordCharge(manager, {
			kind: ChargeKind.PLATFORM_SERVICE,
			organizationId: refund.customerOrganizationId,
			priceMicroUsd: -microUsd(refund.amountMicroUsd),
			at: now,
		});
		if (!charge) {
			throw new Error(`Refund ${refund.id} recorded no service credit charge`);
		}
		await this.coverage.collect(
			manager,
			await manager.findOneOrFail(PaymentChannel, {
				id: charge.paymentChannelId,
			})
		);
		await this.paid.record(manager, refund, CREDITED_TO_BALANCE, now);
	}

	private async refundBatch(
		refund: CustomerRefund,
		teamSafe: Address,
		now: Date
	) {
		const escrow = configuredEscrow(this.config);
		const amountMicroUsd = microUsd(refund.amountMicroUsd);
		const { treasury } = await this.terms.governed();
		return safeTransactionBatch(
			escrow.chainId,
			treasury,
			SAFE_REFUND_BATCH.NAME,
			`Refund ${amountMicroUsd} micro-USD to team wallet ${teamSafe} (refund ${refund.id})`,
			[
				{
					to: configuredPayouts(this.config).contractAddress,
					data: encodeFunctionData({
						abi: snapflowSupplierPayoutsAbi,
						functionName: 'withdrawMargin',
						args: [amountMicroUsd],
					}),
				},
				{
					to: this.config.get('settlement.usdcAddress'),
					data: withRefundReference(
						encodeFunctionData({
							abi: erc20Abi,
							functionName: 'transfer',
							args: [teamSafe, amountMicroUsd],
						}),
						refund.id
					),
				},
			],
			now
		);
	}
}
