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
import {
	ConflictException,
	ForbiddenException,
	HttpException,
	Injectable,
} from '@nestjs/common';
import { channelIdOf, escrowDomain } from '@snapflow/contracts/escrow';
import type { Address } from 'viem';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { ControlWakeService } from '../../../infra/control-wake/services/control-wake.service';
import type { PlacementPrice } from '../../../marketplace/entities/placement-price.entity';
import { MarketplaceErrorCode } from '../../../marketplace/enums/marketplace-error-code.enum';
import { ZERO_MICRO_USD } from '../../constants/escrow.constants';
import {
	SETTLEMENT_WAKE_TOPIC,
	SettlementErrorCode,
} from '../../constants/payment-channel.constants';
import { PaymentWalletErrorCode } from '../../constants/payment-wallet.constants';
import { PaymentChannel } from '../../entities/channels/payment-channel.entity';
import { PaymentChannelCharge } from '../../entities/channels/payment-channel-charge.entity';
import { SupplierAccount } from '../../entities/payouts/supplier-account.entity';
import { ChargeKind } from '../../enums/channels/charge-kind.enum';
import { currentHostKey } from '../../queries/host-keys.query';
import { hasServiceStopped } from '../../queries/sanctions/service-stopping-cases.query';
import { unsettledChargedMicroUsd } from '../../queries/vouchers/price-charges.query';
import { teamWalletAddress } from '../../queries/wallets/team-wallet-owners.query';
import { boundCharge } from '../../utils/channels/channel-charge.util';
import { organizationChannelSalt } from '../../utils/channels/channel-salt.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';

export type MachineParties = Pick<
	PlacementPrice,
	'customerOrganizationId' | 'hostOrganizationId' | 'machineId'
>;

export type ChargeSource =
	| { kind: typeof ChargeKind.COMPUTE; placementPrice: PlacementPrice }
	| {
			kind: typeof ChargeKind.VOLUME;
			volumeId: string;
			parties: MachineParties;
			at: Date;
	  }
	| {
			kind: typeof ChargeKind.STORAGE;
			organizationId: string;
			chargedMicroUsd: bigint;
			at: Date;
	  }
	| {
			kind: typeof ChargeKind.PLATFORM_SERVICE;
			organizationId: string;
			priceMicroUsd: bigint;
			at: Date;
	  };

export type ChargeEnd =
	| Pick<PaymentChannelCharge, 'placementPriceId'>
	| Pick<PaymentChannelCharge, 'id'>;

interface HostParties {
	machineId: string;
	hostOrganizationId: string;
	hostAddress: Address;
}

function activate(channel: PaymentChannel, at: Date): void {
	if (channel.nextIssueAt !== null) return;
	channel.nextIssueAt = at;
	channel.coveredAt = at;
}

@Injectable()
export class PaymentChannelService {
	constructor(
		private readonly config: TypedConfigService,
		private readonly wakes: ControlWakeService
	) {}

	async recordCharge(
		manager: EntityManager,
		source: ChargeSource
	): Promise<PaymentChannelCharge | null> {
		switch (source.kind) {
			case ChargeKind.COMPUTE:
				return this.recordCompute(manager, source.placementPrice);
			case ChargeKind.VOLUME:
				return this.recordSupplied(
					manager,
					source.parties,
					{
						kind: ChargeKind.VOLUME,
						placementPriceId: null,
						workloadId: null,
						volumeId: source.volumeId,
					},
					source.at
				);
			case ChargeKind.STORAGE:
				return this.recordStorage(
					manager,
					source.organizationId,
					source.chargedMicroUsd,
					source.at
				);
			case ChargeKind.PLATFORM_SERVICE:
				return this.recordPlatformService(
					manager,
					source.organizationId,
					source.priceMicroUsd,
					source.at
				);
		}
	}

	async endCharge(
		manager: EntityManager,
		which: ChargeEnd,
		endedAt: Date
	): Promise<void> {
		const found = await manager.findOne(PaymentChannelCharge, which);
		if (!found) return;
		const channel = await manager.findOneOrFail(
			PaymentChannel,
			{ id: found.paymentChannelId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
		);
		const charge = await manager.findOneOrFail(
			PaymentChannelCharge,
			{ id: found.id },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
		);
		if (charge.endedAt !== null) return;
		charge.endedAt = endedAt;
		channel.nextIssueAt = endedAt;
		await manager.flush();
		this.notify(manager, charge);
	}

	private recordCompute(
		manager: EntityManager,
		placementPrice: PlacementPrice
	): Promise<PaymentChannelCharge | null> {
		return this.recordSupplied(
			manager,
			placementPrice,
			{
				kind: ChargeKind.COMPUTE,
				placementPriceId: placementPrice.id,
				workloadId: placementPrice.workloadId,
				volumeId: null,
			},
			placementPrice.startedAt
		);
	}

	private async recordSupplied(
		manager: EntityManager,
		parties: MachineParties,
		source: Pick<
			PaymentChannelCharge,
			'kind' | 'placementPriceId' | 'workloadId' | 'volumeId'
		>,
		at: Date
	): Promise<PaymentChannelCharge> {
		const host = await this.paidHost(manager, parties);
		const channel = await this.channel(
			manager,
			parties.customerOrganizationId,
			at
		);
		const charge = manager.create(PaymentChannelCharge, {
			...source,
			...host,
			paymentChannelId: channel.id,
			priceMicroUsd: ZERO_MICRO_USD,
			supplyCostMicroUsd: ZERO_MICRO_USD,
			collectedMicroUsd: ZERO_MICRO_USD,
			writtenOffMicroUsd: ZERO_MICRO_USD,
			postedMicroUsd: ZERO_MICRO_USD,
			refundedMicroUsd: ZERO_MICRO_USD,
			supplyReleasedMicroUsd: ZERO_MICRO_USD,
			reclaimedMicroUsd: ZERO_MICRO_USD,
			postingHeldReason: null,
			startedAt: at,
			endedAt: null,
			settledAt: null,
		});
		activate(channel, at);
		await manager.flush();
		this.notify(manager, charge);
		return charge;
	}

	private async recordStorage(
		manager: EntityManager,
		organizationId: string,
		chargedMicroUsd: bigint,
		at: Date
	): Promise<PaymentChannelCharge> {
		if (chargedMicroUsd <= 0n) {
			throw new Error(
				`Storage of organization ${organizationId} charged nothing to record`
			);
		}
		const channel = await this.channel(manager, organizationId, at);
		const existing = await manager.findOne(
			PaymentChannelCharge,
			{ paymentChannelId: channel.id, kind: ChargeKind.STORAGE },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const charge =
			existing ??
			manager.create(PaymentChannelCharge, {
				...this.platformCharge(channel, ChargeKind.STORAGE, at),
				priceMicroUsd: ZERO_MICRO_USD,
			});
		charge.priceMicroUsd = (
			microUsd(charge.priceMicroUsd) + chargedMicroUsd
		).toString();
		activate(channel, at);
		await manager.flush();
		return charge;
	}

	private async recordPlatformService(
		manager: EntityManager,
		organizationId: string,
		priceMicroUsd: bigint,
		at: Date
	): Promise<PaymentChannelCharge> {
		return this.recordSettled(
			manager,
			await this.channel(manager, organizationId, at),
			priceMicroUsd,
			at
		);
	}

	recordCredit(
		manager: EntityManager,
		channel: PaymentChannel,
		creditMicroUsd: bigint,
		at: Date
	): Promise<PaymentChannelCharge> {
		return this.recordSettled(manager, channel, -creditMicroUsd, at);
	}

	private async recordSettled(
		manager: EntityManager,
		channel: PaymentChannel,
		priceMicroUsd: bigint,
		at: Date
	): Promise<PaymentChannelCharge> {
		const charge = manager.create(PaymentChannelCharge, {
			...this.platformCharge(channel, ChargeKind.PLATFORM_SERVICE, at),
			priceMicroUsd: priceMicroUsd.toString(),
			endedAt: at,
			settledAt: at,
		});
		channel.settledChargedMicroUsd = (
			microUsd(channel.settledChargedMicroUsd) + priceMicroUsd
		).toString();
		if (priceMicroUsd < 0n) {
			channel.creditedMicroUsd = (
				microUsd(channel.creditedMicroUsd) - priceMicroUsd
			).toString();
		}
		activate(channel, at);
		await this.refreshCharged(manager, channel);
		return charge;
	}

	async refreshCharged(
		manager: EntityManager,
		channel: PaymentChannel
	): Promise<void> {
		await manager.flush();
		channel.chargedMicroUsd = boundCharge(
			microUsd(channel.settledChargedMicroUsd) +
				(await unsettledChargedMicroUsd(manager, channel.id)),
			channel
		).toString();
		await manager.flush();
	}

	private platformCharge(
		channel: PaymentChannel,
		kind: typeof ChargeKind.STORAGE | typeof ChargeKind.PLATFORM_SERVICE,
		at: Date
	) {
		return {
			paymentChannelId: channel.id,
			kind,
			placementPriceId: null,
			workloadId: null,
			volumeId: null,
			machineId: null,
			hostOrganizationId: null,
			hostAddress: null,
			supplyCostMicroUsd: ZERO_MICRO_USD,
			collectedMicroUsd: ZERO_MICRO_USD,
			writtenOffMicroUsd: ZERO_MICRO_USD,
			postedMicroUsd: ZERO_MICRO_USD,
			refundedMicroUsd: ZERO_MICRO_USD,
			supplyReleasedMicroUsd: ZERO_MICRO_USD,
			reclaimedMicroUsd: ZERO_MICRO_USD,
			postingHeldReason: null,
			startedAt: at,
			endedAt: null,
			settledAt: null,
		};
	}

	private async paidHost(
		manager: EntityManager,
		{ hostOrganizationId, machineId }: MachineParties
	): Promise<HostParties> {
		const hostAddress = await currentHostKey(manager, machineId);
		if (!hostAddress) {
			throw new ConflictException({
				code: SettlementErrorCode.HOST_KEY_REQUIRED,
				message: 'The machine has not enrolled a host key to be paid at',
			});
		}
		const account = await manager.findOne(
			SupplierAccount,
			{ ...configuredPayouts(this.config), hostAddress },
			{ fields: ['payoutAddress'] }
		);
		if (!account?.payoutAddress) {
			throw new ConflictException({
				code: MarketplaceErrorCode.PAYOUT_NOT_PINNED,
				message: 'The machine host has not pinned a payout address',
			});
		}
		return { machineId, hostOrganizationId, hostAddress };
	}

	async channel(
		manager: EntityManager,
		organizationId: string,
		at: Date
	): Promise<PaymentChannel> {
		const escrow = configuredEscrow(this.config);
		const customerAddress = await this.teamAddress(manager, organizationId);
		const salt = organizationChannelSalt(organizationId);
		const channelId = channelIdOf(
			escrowDomain(escrow.chainId, escrow.contractAddress),
			{ customer: customerAddress, salt }
		);
		await manager.upsert(
			PaymentChannel,
			{
				...escrow,
				customerOrganizationId: organizationId,
				customerAddress,
				salt,
				channelId,
				chargedMicroUsd: ZERO_MICRO_USD,
				settledChargedMicroUsd: ZERO_MICRO_USD,
				issuedMicroUsd: ZERO_MICRO_USD,
				signedMicroUsd: ZERO_MICRO_USD,
				latestVoucherId: null,
				claimedMicroUsd: ZERO_MICRO_USD,
				writtenOffMicroUsd: ZERO_MICRO_USD,
				unsignedWrittenOffMicroUsd: ZERO_MICRO_USD,
				creditedMicroUsd: ZERO_MICRO_USD,
				allocatedMicroUsd: ZERO_MICRO_USD,
				coveredAt: at,
				nextIssueAt: null,
				voucherError: null,
				lastClaimedAt: null,
				claimError: null,
			},
			{
				onConflictFields: ['chainId', 'contractAddress', 'channelId'],
				onConflictAction: 'ignore',
			}
		);
		return manager.findOneOrFail(
			PaymentChannel,
			{ ...escrow, channelId },
			{ lockMode: LockMode.PESSIMISTIC_WRITE, refresh: true }
		);
	}

	async chargeable(
		manager: EntityManager,
		organizationId: string
	): Promise<boolean> {
		return !(
			(await this.team(manager, organizationId)) instanceof HttpException
		);
	}

	private async teamAddress(
		manager: EntityManager,
		organizationId: string
	): Promise<Address> {
		const team = await this.team(manager, organizationId);
		if (team instanceof HttpException) throw team;
		return team;
	}

	private async team(
		manager: EntityManager,
		organizationId: string
	): Promise<Address | HttpException> {
		const escrow = configuredEscrow(this.config);
		const address = await teamWalletAddress(
			manager,
			escrow,
			organizationId,
			LockMode.PESSIMISTIC_READ
		);
		if (!address) {
			return new ConflictException({
				code: SettlementErrorCode.TEAM_WALLET_REQUIRED,
				message: 'Create the team wallet to pay for workloads on this machine',
			});
		}
		if (await hasServiceStopped(manager, organizationId)) {
			return new ForbiddenException({
				code: PaymentWalletErrorCode.ADDRESS_SANCTIONED,
				message:
					'This account cannot be used. Snapflow is required by law to stop service. You can contact us to correct an error.',
			});
		}
		return address;
	}

	private notify(
		manager: EntityManager,
		{ machineId }: Pick<PaymentChannelCharge, 'machineId'>
	): void {
		if (machineId === null) return;
		this.wakes.notifyAfterCommit(manager, SETTLEMENT_WAKE_TOPIC, [machineId]);
	}
}
