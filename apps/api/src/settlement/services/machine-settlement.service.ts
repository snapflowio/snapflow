/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { payoutsDomain } from '@snapflow/contracts/payouts';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import type { Address } from 'viem';
import { canonicalJsonDigest } from '../../common/utils/canonical-json.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { addSeconds, toIsoStringOrNull } from '../../common/utils/time.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Machine } from '../../machine/entities/machine.entity';
import { MachineState } from '../../machine/enums/machine-state.enum';
import {
	HostNoticeKind,
	NOTICE_COOLDOWN_SECONDS,
} from '../../notification/constants/notice.constants';
import { HostNoticeEvent } from '../../notification/events/host-notice.event';
import {
	cooldownNoticeKey,
	enqueueHostNotice,
} from '../../notification/utils/notice-outbox.util';
import { SettingsService } from '../../settings/services/settings.service';
import { VOUCHER_CADENCE } from '../constants/payment-channel.constants';
import {
	type MachineEarningsDto,
	type MachineSettlementDocumentDto,
	type MachineSettlementOrderDto,
	toMachinePayoutsDomainDto,
} from '../dto/machine-settlement.dto';
import { toHostPayoutRegistrationDto } from '../dto/payouts/host-payout-registration.dto';
import { HostWithdrawal } from '../entities/payouts/host-withdrawal.entity';
import type { SupplierAccount } from '../entities/payouts/supplier-account.entity';
import { currentHostKey } from '../queries/host-keys.query';
import { machineOrders } from '../queries/payouts/machine-orders.query';
import {
	latestPayoutRegistration,
	registeringHosts,
} from '../queries/payouts/payout-registrations.query';
import { readyPayoutWallet } from '../queries/payouts/payout-wallet.query';
import {
	hostUnpostedEarnings,
	type UnpostedEarnings,
} from '../queries/payouts/unposted-earnings.query';
import { microUsd } from '../utils/escrow/escrow-amount.util';
import { configuredPayouts } from '../utils/escrow/escrow-identity.util';
import { machinePayoutState } from '../utils/payouts/effective-payout.util';
import { ChainClockService } from './escrow/chain-clock.service';
import { SupplierAccountService } from './payouts/supplier-account.service';

type StableDocument = Omit<
	MachineSettlementDocumentDto,
	'digest' | 'payoutNonce'
>;

const ORDER_RETENTION_SECONDS =
	VOUCHER_CADENCE.INTERVAL_SECONDS * VOUCHER_CADENCE.GRACE_INTERVALS;

const NOTHING_UNPOSTED: UnpostedEarnings = {
	fundedMicroUsd: MicroUsd.ZERO.toString(),
	heldMicroUsd: MicroUsd.ZERO.toString(),
	unsignedMicroUsd: MicroUsd.ZERO.toString(),
	heldReason: null,
	lastPostedAt: null,
};

function fundingInterval(now: Date): number {
	return Math.floor(
		now.getTime() / (VOUCHER_CADENCE.INTERVAL_SECONDS * MILLISECONDS_PER_SECOND)
	);
}

function toMachineEarningsDto(
	account: SupplierAccount | null,
	unposted: UnpostedEarnings
): MachineEarningsDto {
	return {
		accruedUnpostedMicroUsd: unposted.fundedMicroUsd,
		heldMicroUsd: unposted.heldMicroUsd,
		unsignedMicroUsd: unposted.unsignedMicroUsd,
		heldReason: unposted.heldReason,
		lockedMicroUsd: account?.lockedMicroUsd ?? MicroUsd.ZERO.toString(),
		availableMicroUsd: account?.availableMicroUsd ?? MicroUsd.ZERO.toString(),
		nextUnlockAt: toIsoStringOrNull(account?.nextUnlockAt),
		lastPostedAt: toIsoStringOrNull(unposted.lastPostedAt),
		postedTotalMicroUsd:
			account?.postedTotalMicroUsd ?? MicroUsd.ZERO.toString(),
		withdrawnTotalMicroUsd:
			account?.withdrawnTotalMicroUsd ?? MicroUsd.ZERO.toString(),
	};
}

@Injectable()
export class MachineSettlementService {
	private readonly logger = new Logger(MachineSettlementService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly suppliers: SupplierAccountService,
		private readonly chainClock: ChainClockService
	) {}

	async document(
		machine: Pick<Machine, 'id' | 'organizationId'>
	): Promise<MachineSettlementDocumentDto> {
		const manager = this.entityManager.fork();
		const payouts = configuredPayouts(this.config);
		const [current, settings, hostAddress, payoutWalletAddress, now] =
			await Promise.all([
				manager.findOneOrFail(
					Machine,
					{ id: machine.id },
					{ fields: ['draining', 'state'] }
				),
				this.settings.get(),
				currentHostKey(manager, machine.id),
				readyPayoutWallet(manager, machine.organizationId),
				this.chainClock.now(),
			]);
		const [account, registration, registering, orders, earnings, withdrawal] =
			hostAddress
				? await Promise.all([
						this.suppliers.projected(hostAddress, manager),
						latestPayoutRegistration(manager, payouts, hostAddress),
						registeringHosts(manager, payouts, [hostAddress]),
						this.orders(manager, machine.id, now),
						hostUnpostedEarnings(manager, hostAddress),
						manager.findOne(
							HostWithdrawal,
							{ chainId: payouts.chainId, hostAddress },
							{
								orderBy: {
									blockTime: QueryOrder.DESC,
									logIndex: QueryOrder.DESC,
								},
							}
						),
					])
				: [null, null, new Set<Address>(), [], null, null];
		const document: StableDocument = {
			payoutsDomain: toMachinePayoutsDomainDto(
				payoutsDomain(payouts.chainId, payouts.contractAddress)
			),
			hostAddress,
			draining: current.draining || current.state === MachineState.DRAINING,
			payoutWalletAddress,
			payout: {
				current: account?.payoutAddress ?? null,
				pending: account?.pendingPayoutAddress ?? null,
				effectiveAt: toIsoStringOrNull(account?.pendingEffectiveAt),
			},
			payoutState: machinePayoutState({
				account,
				payoutWallet: payoutWalletAddress,
				registering: hostAddress ? registering.has(hostAddress) : false,
				now,
			}),
			payoutRegistration: registration
				? toHostPayoutRegistrationDto(registration)
				: null,
			fundingIntervalSeconds: VOUCHER_CADENCE.INTERVAL_SECONDS,
			fundingGraceIntervals: VOUCHER_CADENCE.GRACE_INTERVALS,
			orders,
			earnings: toMachineEarningsDto(account, earnings ?? NOTHING_UNPOSTED),
			payoutMinimumMicroUsd: MicroUsd.fromCents(
				settings.hostPayoutMinimumCents
			).toString(),
			latestWithdrawal: withdrawal
				? {
						txHash: withdrawal.txHash,
						amountMicroUsd: withdrawal.amountMicroUsd,
						at: withdrawal.blockTime.toISOString(),
					}
				: null,
		};
		if (
			payoutWalletAddress === null &&
			earnings !== null &&
			microUsd(earnings.fundedMicroUsd) + microUsd(earnings.heldMicroUsd) > 0n
		) {
			await this.notifyPayoutWalletMissing(manager, machine);
		}
		const digest = canonicalJsonDigest({
			...document,
			fundingInterval: fundingInterval(now),
		});
		return {
			digest,
			...document,
			payoutNonce: hostAddress ? await this.payoutNonce(hostAddress) : null,
		};
	}

	private async orders(
		manager: EntityManager,
		machineId: string,
		now: Date
	): Promise<MachineSettlementOrderDto[]> {
		const rows = await machineOrders(
			manager,
			machineId,
			addSeconds(now, -ORDER_RETENTION_SECONDS)
		);
		return rows.map((row) => ({
			workloadId: row.workloadId,
			placementPriceId: row.placementPriceId,
			supplyRates: {
				vcpuHourMicroUsd: row.supplyVcpuHourMicroUsd,
				memoryGibHourMicroUsd: row.supplyMemoryGibHourMicroUsd,
				gpuHourMicroUsd: row.supplyGpuHourMicroUsd,
				diskGibMonthMicroUsd: row.supplyDiskGibMonthMicroUsd,
			},
			fundedThrough: row.fundedThrough.toISOString(),
			endedAt: toIsoStringOrNull(row.endedAt),
		}));
	}

	private async payoutNonce(hostAddress: Address): Promise<string | null> {
		try {
			return (await this.suppliers.nonce(hostAddress)).toString();
		} catch (error) {
			this.logger.warn(
				`Serving the settlement document without a payout nonce: ${errorMessage(error)}`
			);
			return null;
		}
	}

	private async notifyPayoutWalletMissing(
		manager: EntityManager,
		machine: Pick<Machine, 'organizationId'>
	): Promise<void> {
		const observedAt = await databaseNow(manager);
		const kind = HostNoticeKind.PAYOUT_WALLET_MISSING;
		await enqueueHostNotice(
			manager,
			new HostNoticeEvent(
				machine.organizationId,
				cooldownNoticeKey(
					observedAt,
					NOTICE_COOLDOWN_SECONDS.payoutWalletMissing,
					kind,
					machine.organizationId
				),
				{ kind },
				observedAt
			)
		);
	}
}
