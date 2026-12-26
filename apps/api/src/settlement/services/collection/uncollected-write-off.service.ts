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
import { Injectable, Logger } from '@nestjs/common';
import { BillingLedgerService } from '../../../billing/services/ledger/billing-ledger.service';
import { errorMessage } from '../../../common/utils/error/error.util';
import { addDays } from '../../../common/utils/time.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	COLLECTION,
	LEDGER_REFERENCE_SEPARATOR,
	UNSIGNED_WRITE_OFF_REFERENCE,
} from '../../constants/collection.constants';
import { SettlementAlertKind } from '../../constants/settlement-alert.constants';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { UncollectedWriteOffReason } from '../../enums/collection/uncollected-write-off-reason.enum';
import type { CollectibleChannel } from '../../queries/collection/collectible-channels.query';
import {
	type UnsignedUsage,
	unsignedUsage,
} from '../../queries/collection/unsigned-usage.query';
import { serviceStoppedOrganizations } from '../../queries/sanctions/service-stopping-cases.query';
import {
	type UnsignedWriteOffClock,
	unsignedWriteOffReason,
} from '../../utils/collection/unsigned-write-off.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { uncollectedWriteOffPosting } from '../../utils/ledger/settlement-posting.util';
import { SettlementAlertService } from '../alerts/settlement-alert.service';
import { PaymentChannelService } from '../channels/payment-channel.service';
import { ChargeCoverageService } from './charge-coverage.service';

const WRITE_OFF_CAUSE: Readonly<Record<UncollectedWriteOffReason, string>> = {
	[UncollectedWriteOffReason.CLAIM_DEADLINE]:
		'the escrow no longer accepts claims on its latest voucher',
	[UncollectedWriteOffReason.SANCTIONS]:
		'its customer is under a confirmed sanctions case',
	[UncollectedWriteOffReason.ORGANIZATION_DELETED]:
		'its customer organization was deleted',
	[UncollectedWriteOffReason.UNSIGNED_AGED]:
		'its customer did not fund the usage within the write-off period',
};

interface WrittenOff {
	reference: string;
	paymentChannelId: string;
	customerOrganizationId: string;
	amountMicroUsd: bigint;
	reason: UncollectedWriteOffReason;
	signed: boolean;
}

interface UnsignedPass extends UnsignedWriteOffClock {
	chainNow: Date;
}

interface Booking {
	reference: string;
	amountMicroUsd: bigint;
	reason: UncollectedWriteOffReason;
}

@Injectable()
export class UncollectedWriteOffService {
	private readonly logger = new Logger(UncollectedWriteOffService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly ledger: BillingLedgerService,
		private readonly coverage: ChargeCoverageService,
		private readonly channels: PaymentChannelService,
		private readonly alerts: SettlementAlertService
	) {}

	async signed(
		collectible: CollectibleChannel,
		reason: UncollectedWriteOffReason
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const channel = await this.lock(manager, collectible.paymentChannelId);
			const amount =
				collectible.cumulativeMicroUsd -
				microUsd(channel.claimedMicroUsd) -
				microUsd(channel.writtenOffMicroUsd);
			if (amount <= 0n || channel.latestVoucherId !== collectible.voucherId) {
				return;
			}
			channel.writtenOffMicroUsd = (
				microUsd(channel.writtenOffMicroUsd) + amount
			).toString();
			const reference = [channel.id, collectible.voucherId].join(
				LEDGER_REFERENCE_SEPARATOR
			);
			const uncharged = await this.book(manager, channel, {
				reference,
				amountMicroUsd: amount,
				reason,
			});
			if (uncharged > 0n) {
				this.logger.error(
					`Payment channel ${channel.id} wrote off ${uncharged} micro-USD of its signed voucher that its charges no longer had uncovered`
				);
			}
			await this.report(manager, {
				reference,
				paymentChannelId: collectible.paymentChannelId,
				customerOrganizationId: collectible.customerOrganizationId,
				amountMicroUsd: amount,
				reason,
				signed: true,
			});
		});
	}

	async unsignedDue(chainNow: Date, frozen: boolean): Promise<void> {
		const manager = this.entityManager.fork();
		const pass: UnsignedPass = {
			chainNow,
			frozen,
			agedBefore: addDays(
				chainNow,
				-this.config.get('settlement.unsignedUsageWriteOffDays')
			),
		};
		const due = await this.unsignedReasons(
			manager,
			await unsignedUsage(manager, configuredEscrow(this.config), chainNow),
			pass
		);
		for (const paymentChannelId of due.keys()) {
			try {
				await this.unsigned(paymentChannelId, pass);
			} catch (error) {
				await this.alerts.raise(
					SettlementAlertKind.COLLECTION_FAILED,
					`Writing off the unsigned usage of payment channel ${paymentChannelId} failed and nothing was booked for it: ${errorMessage(error)}. It is tried again with the next hourly write-off.`,
					paymentChannelId
				);
			}
		}
	}

	private async unsignedReasons(
		manager: EntityManager,
		usages: readonly UnsignedUsage[],
		clock: UnsignedWriteOffClock
	): Promise<Map<string, UncollectedWriteOffReason>> {
		const { stopped, confirmed } = await serviceStoppedOrganizations(manager, [
			...new Set(usages.map((usage) => usage.customerOrganizationId)),
		]);
		const reasons = new Map<string, UncollectedWriteOffReason>();
		for (const usage of usages) {
			const reason = unsignedWriteOffReason(
				{
					...usage,
					sanctioned: confirmed.has(usage.customerOrganizationId),
					suspended:
						usage.suspended || stopped.has(usage.customerOrganizationId),
				},
				clock
			);
			if (reason !== null) reasons.set(usage.paymentChannelId, reason);
		}
		return reasons;
	}

	private async unsigned(
		paymentChannelId: string,
		pass: UnsignedPass
	): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const channel = await this.lock(manager, paymentChannelId);
			await this.coverage.collect(manager, channel);
			await this.channels.refreshCharged(manager, channel);
			const [usage] = await unsignedUsage(
				manager,
				channel,
				pass.chainNow,
				channel.id
			);
			if (!usage) return;
			const reason = (await this.unsignedReasons(manager, [usage], pass)).get(
				channel.id
			);
			if (reason === undefined) return;
			const writtenOff =
				microUsd(channel.unsignedWrittenOffMicroUsd) + usage.unsignedMicroUsd;
			channel.unsignedWrittenOffMicroUsd = writtenOff.toString();
			const reference = [
				channel.id,
				UNSIGNED_WRITE_OFF_REFERENCE,
				writtenOff,
			].join(LEDGER_REFERENCE_SEPARATOR);
			const uncharged = await this.book(manager, channel, {
				reference,
				amountMicroUsd: usage.unsignedMicroUsd,
				reason,
			});
			if (uncharged > 0n) {
				throw new Error(
					`The unsigned usage of ${usage.unsignedMicroUsd} micro-USD is ${uncharged} micro-USD more than the charges still have uncovered`
				);
			}
			await this.report(manager, {
				reference,
				paymentChannelId: channel.id,
				customerOrganizationId: channel.customerOrganizationId,
				amountMicroUsd: usage.unsignedMicroUsd,
				reason,
				signed: false,
			});
		});
	}

	private lock(
		manager: EntityManager,
		paymentChannelId: string
	): Promise<PaymentChannel> {
		return manager.findOneOrFail(
			PaymentChannel,
			{ id: paymentChannelId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
	}

	private async book(
		manager: EntityManager,
		channel: PaymentChannel,
		{ reference, amountMicroUsd, reason }: Booking
	): Promise<bigint> {
		const write = { reference, at: await databaseNow(manager) };
		await this.ledger.post(
			manager,
			uncollectedWriteOffPosting({
				...write,
				customerOrganizationId: channel.customerOrganizationId,
				paymentChannelId: channel.id,
				amountMicroUsd,
				reason,
			})
		);
		return this.coverage.writeOff(manager, channel.id, amountMicroUsd, write);
	}

	private async report(
		manager: EntityManager,
		written: WrittenOff
	): Promise<void> {
		if (written.amountMicroUsd <= 0n) return;
		const usdc = MicroUsd.of(written.amountMicroUsd).toUsd();
		const state = written.signed ? 'signed but unclaimed' : 'unsigned';
		this.logger.warn(
			`Wrote off ${usdc} USDC of ${state} usage of payment channel ${written.paymentChannelId} because ${WRITE_OFF_CAUSE[written.reason]}`
		);
		if (written.amountMicroUsd < COLLECTION.WRITE_OFF_ALERT_MICRO_USD) return;
		await this.alerts.record(
			manager,
			SettlementAlertKind.UNCOLLECTED_WRITE_OFF,
			`Payment channel ${written.paymentChannelId} of organization ${written.customerOrganizationId} had ${usdc} USDC of ${state} usage when ${WRITE_OFF_CAUSE[written.reason]}; it was written off as bad debt.`,
			written.reference
		);
	}
}
