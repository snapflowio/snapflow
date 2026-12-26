/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { escrowDomain, hashVoucher } from '@snapflow/contracts/escrow';
import type { Hex } from 'viem';
import { BillingBudget } from '../../../billing/entities/billing-budget.entity';
import { organizationMonthSpend } from '../../../billing/queries/organization-spend.query';
import { blockingBudgetLimits } from '../../../billing/utils/billing-budget.util';
import { utcBillingMonth } from '../../../billing/utils/billing-period.util';
import { VOUCHER_CUSTOMER_LOCK_NAMESPACE } from '../../../common/constants/advisory-lock.constants';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { addMilliseconds, addSeconds } from '../../../common/utils/time.util';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import { lockAdvisoryKey } from '../../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import {
	CHARGE_SETTLE_DELAY_MILLISECONDS,
	SETTLEMENT_WAKE_TOPIC,
	VOUCHER_CADENCE,
} from '../../constants/payment-channel.constants';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import type { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { EscrowSigner } from '../../entities/delegated-signer/escrow-signer.entity';
import { EscrowAccount } from '../../entities/escrow/escrow-account.entity';
import { PaymentVoucher } from '../../entities/vouchers/payment-voucher.entity';
import type { VoucherLimit } from '../../enums/vouchers/voucher-limit.enum';
import { activeDelegatedSigner } from '../../queries/delegated-signer/delegated-signer.query';
import { lockEarningsPlan } from '../../queries/earnings/earnings-plan-lock.query';
import { escrowUnfrozenSeconds } from '../../queries/escrow/escrow-unfrozen-time.query';
import { accountRefusal } from '../../queries/vouchers/account-refusal.query';
import { customerOutstanding } from '../../queries/vouchers/customer-outstanding.query';
import { latestVouchers } from '../../queries/vouchers/latest-vouchers.query';
import {
	type MeteredCharge,
	meteredCharges,
} from '../../queries/vouchers/price-charges.query';
import { receiptChainHeads } from '../../queries/vouchers/receipt-chain-head.query';
import { signerOutstanding } from '../../queries/vouchers/signer-outstanding.query';
import type { VoucherEvidence } from '../../types/payment-channel.types';
import {
	billableMicroUsd,
	type ChargeAmounts,
	closedMicroUsd,
	meteredAmounts,
} from '../../utils/channels/channel-charge.util';
import { chainSeconds, microUsd } from '../../utils/escrow/escrow-amount.util';
import { chainTimestamp } from '../../utils/escrow/escrow-event-record.util';
import { signerRoomNow } from '../../utils/escrow/signer-budget.util';
import { receiptHeadsMetadata } from '../../utils/vouchers/receipt-chain.util';
import { checkGrant } from '../../utils/vouchers/signer-grant.util';
import {
	channelBound,
	type SignerBound,
	signableCumulative,
} from '../../utils/vouchers/voucher-limit.util';
import { voucherMessage } from '../../utils/vouchers/voucher-message.util';
import { PaymentChannelService } from '../channels/payment-channel.service';
import { ChargeCoverageService } from '../collection/charge-coverage.service';
import { DelegatedSignerService } from '../delegated-signer/delegated-signer.service';
import { MeteringRefundService } from '../refunds/metering-refund.service';

export interface VoucherChainClock {
	now: Date;
	reachedSeconds: bigint;
}

interface SettlingCharge {
	charge: PaymentChannelCharge;
	measured: ChargeAmounts;
}

interface ChannelBalance {
	available: bigint;
	outstanding: bigint;
}

type SignerScope =
	| { bound: SignerBound; unusable: null }
	| { bound: null; unusable: VoucherLimit };

@Injectable()
export class VoucherIssuanceService {
	constructor(
		private readonly delegatedSigners: DelegatedSignerService,
		private readonly wakes: ControlWakeService,
		private readonly coverage: ChargeCoverageService,
		private readonly meteringRefunds: MeteringRefundService,
		private readonly channels: PaymentChannelService
	) {}

	async evaluate(
		manager: EntityManager,
		paymentChannelId: string,
		chainClock: VoucherChainClock
	): Promise<void> {
		const channel = await manager.findOneOrFail(
			PaymentChannel,
			{ id: paymentChannelId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		await lockAdvisoryKey(
			manager,
			`${channel.chainId}:${channel.contractAddress}:${channel.customerAddress}`,
			VOUCHER_CUSTOMER_LOCK_NAMESPACE
		);
		const now = await databaseNow(manager);
		const { now: chainNow, reachedSeconds: chainReachedSeconds } = chainClock;
		const charges = await this.meterCharges(manager, channel, now);
		const previous = microUsd(channel.issuedMicroUsd);
		const closed = closedMicroUsd(channel);
		const balance = await this.balance(manager, channel);
		const refusal = await accountRefusal(
			manager,
			{
				escrow: channel,
				customerAddress: channel.customerAddress,
				organizationId: channel.customerOrganizationId,
			},
			chainNow
		);
		const scope = await this.signerScope(manager, channel, chainNow, closed);
		const unusable = refusal ?? scope.unusable;
		const charged = billableMicroUsd(channel);
		const signable = signableCumulative({
			charged,
			previous,
			balanceBound: channelBound(
				balance.available,
				balance.outstanding,
				closed
			),
			budgetBound: await this.budgetBound(manager, channel, previous, now),
			signerBound: scope.bound,
		});
		const voucherError = unusable ?? signable.limitedBy;
		const limitChanged = voucherError !== channel.voucherError;
		channel.voucherError = voucherError;
		if (unusable === null && signable.cumulative > previous) {
			const heads = await this.receiptHeads(manager, charges);
			await this.issue(
				manager,
				channel,
				signable.cumulative,
				{ now, chainReachedSeconds },
				heads,
				{
					chargedMicroUsd: charged.toString(),
					availableMicroUsd: balance.available.toString(),
					outstandingMicroUsd: balance.outstanding.toString(),
					signerRemainingMicroUsd:
						scope.bound === null
							? null
							: (scope.bound.bound - closed).toString(),
					limitedBy: signable.limitedBy,
					receiptHeads: heads,
				}
			);
			this.notify(manager, charges);
		} else if (limitChanged) {
			this.notify(manager, charges);
		}
		const signed = microUsd(channel.signedMicroUsd);
		if (signed >= charged) channel.coveredAt = now;
		const idle =
			signed >= charged &&
			charges.every(({ charge }) => charge.settledAt !== null);
		channel.nextIssueAt = idle
			? null
			: addSeconds(now, VOUCHER_CADENCE.INTERVAL_SECONDS);
	}

	private async signerScope(
		manager: EntityManager,
		channel: PaymentChannel,
		at: Date,
		closed: bigint
	): Promise<SignerScope> {
		const delegated = await activeDelegatedSigner(
			manager,
			channel,
			channel.customerAddress
		);
		const grant = delegated
			? await manager.findOne(EscrowSigner, {
					chainId: channel.chainId,
					contractAddress: channel.contractAddress,
					signerAddress: delegated.signerAddress,
					customerAddress: channel.customerAddress,
				})
			: null;
		const check = checkGrant(grant, at);
		if (check.limit !== null) return { bound: null, unusable: check.limit };
		const outstanding = await signerOutstanding(
			manager,
			check.usable,
			channel.id
		);
		const { room, limit } = signerRoomNow(
			check.usable,
			await escrowUnfrozenSeconds(manager, channel, at)
		);
		return {
			bound: { bound: channelBound(room, outstanding, closed), limit },
			unusable: null,
		};
	}

	private async budgetBound(
		manager: EntityManager,
		channel: PaymentChannel,
		previous: bigint,
		now: Date
	): Promise<bigint | null> {
		const organizationId = channel.customerOrganizationId;
		const limit = blockingBudgetLimits(
			await manager.findOne(BillingBudget, { organizationId })
		).monthlyLimitMicroUsd;
		if (limit === null) return null;
		const spend = await organizationMonthSpend(
			manager,
			organizationId,
			utcBillingMonth(now).start
		);
		return spend.lessThan(limit) ? null : previous;
	}

	private async meterCharges(
		manager: EntityManager,
		channel: PaymentChannel,
		now: Date
	): Promise<MeteredCharge[]> {
		const charges = await meteredCharges(manager, channel, now);
		const settling: SettlingCharge[] = [];
		for (const metered of charges) {
			const { charge } = metered;
			const measured = {
				priceMicroUsd: metered.priceMicroUsd.toBigInt(),
				supplyCostMicroUsd: metered.supplyCostMicroUsd.toBigInt(),
			};
			const amounts = meteredAmounts(charge, measured);
			charge.priceMicroUsd = amounts.priceMicroUsd.toString();
			charge.supplyCostMicroUsd = amounts.supplyCostMicroUsd.toString();
			if (
				charge.endedAt !== null &&
				!metered.reconciling &&
				now >= addMilliseconds(charge.endedAt, CHARGE_SETTLE_DELAY_MILLISECONDS)
			) {
				settling.push({ charge, measured });
			}
		}
		if (
			settling.some(({ charge, measured }) =>
				this.meteringRefunds.due(charge, measured)
			)
		) {
			await lockEarningsPlan(manager);
		}
		await manager.flush();
		for (const { charge, measured } of settling) {
			if (
				!(await this.meteringRefunds.settle(
					manager,
					channel,
					charge,
					measured,
					now
				))
			) {
				continue;
			}
			charge.settledAt = now;
			channel.settledChargedMicroUsd = (
				microUsd(channel.settledChargedMicroUsd) +
				microUsd(charge.priceMicroUsd)
			).toString();
		}
		await manager.flush();
		await this.coverage.collect(manager, channel);
		await this.channels.refreshCharged(manager, channel);
		return charges;
	}

	private async balance(
		manager: EntityManager,
		channel: PaymentChannel
	): Promise<ChannelBalance> {
		const account = await manager.findOne(EscrowAccount, {
			chainId: channel.chainId,
			contractAddress: channel.contractAddress,
			address: channel.customerAddress,
		});
		return {
			available: microUsd(account?.freeMicroUsd ?? ZERO_MICRO_USD),
			outstanding: await customerOutstanding(
				manager,
				channel,
				channel.customerAddress,
				channel.id
			),
		};
	}

	private receiptHeads(
		manager: EntityManager,
		charges: readonly MeteredCharge[]
	): Promise<Hex[]> {
		return receiptChainHeads(
			manager,
			charges.flatMap(({ charge, placementId }) =>
				charge.settledAt !== null || placementId === null ? [] : [placementId]
			)
		);
	}

	private async issue(
		manager: EntityManager,
		channel: PaymentChannel,
		cumulative: bigint,
		clocks: { now: Date; chainReachedSeconds: bigint },
		heads: readonly Hex[],
		evidence: VoucherEvidence
	): Promise<void> {
		const { now, chainReachedSeconds } = clocks;
		const latest = (await latestVouchers(manager, [channel])).get(channel.id);
		const stored = {
			cumulativeMicroUsd: cumulative.toString(),
			timestamp: chainTimestamp(
				latest
					? maxBigInt(chainReachedSeconds, chainSeconds(latest.timestamp))
					: chainReachedSeconds
			),
			metadata: receiptHeadsMetadata(heads),
		};
		const message = voucherMessage(channel, stored);
		const digest = hashVoucher(
			escrowDomain(channel.chainId, channel.contractAddress),
			message
		);
		const voucher = manager.create(PaymentVoucher, {
			...stored,
			paymentChannelId: channel.id,
			sequence: (latest?.sequence ?? 0) + 1,
			digest,
			signerAddress: null,
			signature: null,
			signedAt: null,
			createdAt: now,
		});
		channel.issuedMicroUsd = stored.cumulativeMicroUsd;
		const signer = await this.delegatedSigners.forCustomer(
			manager,
			channel.customerAddress
		);
		if (!signer) throw new Error('A usable scope implies a delegated signer');
		await manager.flush();
		const signature = await this.delegatedSigners.signVoucher(
			manager,
			signer,
			channel,
			{ voucherId: voucher.id, digest, message, evidence },
			now
		);
		manager.assign(voucher, {
			signerAddress: signer.signerAddress,
			signature,
			signedAt: now,
		});
		channel.signedMicroUsd = stored.cumulativeMicroUsd;
		channel.latestVoucherId = voucher.id;
	}

	private notify(
		manager: EntityManager,
		charges: readonly MeteredCharge[]
	): void {
		const machineIds = [
			...new Set(charges.flatMap(({ charge }) => charge.machineId ?? [])),
		];
		if (machineIds.length === 0) return;
		this.wakes.notifyAfterCommit(manager, SETTLEMENT_WAKE_TOPIC, machineIds);
	}
}
