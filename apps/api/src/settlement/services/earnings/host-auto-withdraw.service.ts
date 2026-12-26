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
import {
	Injectable,
	Logger,
	ServiceUnavailableException,
} from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { snapflowSupplierPayoutsAbi } from '@snapflow/contracts/payouts';
import type { Redis } from 'ioredis';
import { encodeFunctionData, isAddress } from 'viem';
import { scopedAbortSignal } from '../../../common/utils/concurrency/abort-scope.util';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { errorMessage } from '../../../common/utils/error/error.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { SettingsService } from '../../../settings/services/settings.service';
import { HOST_AUTO_WITHDRAW } from '../../constants/earnings.constants';
import { HOST_WITHDRAWAL_REQUEST } from '../../constants/host-payouts.constants';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import { RelayRefusedException } from '../../exceptions/relay-refused.exception';
import {
	autoWithdrawableHosts,
	requestedWithdrawableHosts,
	type WithdrawableHost,
	type WithdrawableHostCursor,
} from '../../queries/earnings/withdrawable-hosts.query';
import type { EscrowIdentity } from '../../types/escrow.types';
import { isDefinitiveRevert } from '../../utils/chain-error.util';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import {
	payoutPinnedTo,
	projectedPayoutPin,
} from '../../utils/payouts/effective-payout.util';
import { ChainClockService } from '../escrow/chain-clock.service';
import { OperatorTransactionService } from '../operator/operator-transaction.service';
import { HostWithdrawalQueueService } from '../payouts/host-withdrawal-queue.service';
import { SupplierAccountService } from '../payouts/supplier-account.service';
import { SanctionsPayoutGuardService } from '../sanctions/sanctions-payout-guard.service';
import { SanctionsScreeningService } from '../wallets/sanctions-screening.service';

const WithdrawOutcome = {
	SENT: 'sent',
	REFUSED: 'refused',
	RETRY: 'retry',
} as const;

type WithdrawOutcome = (typeof WithdrawOutcome)[keyof typeof WithdrawOutcome];

@Injectable()
export class HostAutoWithdrawService {
	private readonly logger = new Logger(HostAutoWithdrawService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@InjectRedis() private readonly redis: Redis,
		private readonly config: TypedConfigService,
		private readonly locks: RedisLockProvider,
		private readonly settings: SettingsService,
		private readonly transactions: OperatorTransactionService,
		private readonly suppliers: SupplierAccountService,
		private readonly screening: SanctionsScreeningService,
		private readonly payoutGuard: SanctionsPayoutGuardService,
		private readonly requests: HostWithdrawalQueueService,
		private readonly chainClock: ChainClockService
	) {}

	async withdrawDue(): Promise<void> {
		const after = await this.cursor();
		if (
			after === null &&
			!(await this.locks.claim(
				HOST_AUTO_WITHDRAW.CLAIM_KEY,
				this.config.get('settlement.hostAutoWithdrawIntervalSeconds')
			))
		) {
			return;
		}
		let settled = false;
		try {
			settled = await this.withdrawPage(after);
		} finally {
			if (!settled) {
				await this.locks.releaseClaim(HOST_AUTO_WITHDRAW.CLAIM_KEY);
			}
		}
	}

	async withdrawRequested(): Promise<void> {
		for (const organizationId of await this.requests.expired()) {
			this.logger.warn(
				`The withdrawal organization ${organizationId} asked for could not be finished in time and is given up`
			);
			await this.requests.markRefused(organizationId);
			await this.requests.remove(organizationId);
		}
		const organizationIds = await this.requests.oldest();
		if (organizationIds.length === 0 || !(await this.screeningAvailable())) {
			return;
		}
		const now = await this.chainClock.now();
		for (const organizationId of organizationIds) {
			if (scopedAbortSignal()?.aborted) return;
			await this.withdrawFor(organizationId, now);
		}
	}

	private async withdrawFor(organizationId: string, now: Date): Promise<void> {
		const payouts = configuredPayouts(this.config);
		const manager = this.entityManager.fork();
		const hosts = await requestedWithdrawableHosts(
			manager,
			payouts,
			organizationId,
			MicroUsd.fromCents(HOST_WITHDRAWAL_REQUEST.MINIMUM_CENTS).toBigInt(),
			HOST_WITHDRAWAL_REQUEST.BATCH_SIZE
		);
		const held = await this.payoutGuard.payoutHeldHosts(manager, hosts);
		let finished = hosts.length < HOST_WITHDRAWAL_REQUEST.BATCH_SIZE;
		for (const host of hosts) {
			if (scopedAbortSignal()?.aborted) return;
			const outcome = held.has(host.hostAddress)
				? await this.refuseHeld(host)
				: await this.withdraw(payouts, host, now);
			if (outcome === WithdrawOutcome.REFUSED) {
				await this.requests.markRefused(organizationId);
			}
			if (outcome === WithdrawOutcome.RETRY) finished = false;
		}
		if (finished) await this.requests.remove(organizationId);
	}

	private async refuseHeld({
		hostAddress,
	}: WithdrawableHost): Promise<WithdrawOutcome> {
		await this.payoutGuard.withdrawalRefused(hostAddress);
		return WithdrawOutcome.REFUSED;
	}

	private async withdrawPage(
		after: WithdrawableHostCursor | null
	): Promise<boolean> {
		const payouts = configuredPayouts(this.config);
		const { hostPayoutMinimumCents } = await this.settings.get();
		const manager = this.entityManager.fork();
		const hosts = await autoWithdrawableHosts(
			manager,
			payouts,
			MicroUsd.fromCents(hostPayoutMinimumCents).toBigInt(),
			after,
			HOST_AUTO_WITHDRAW.BATCH_SIZE
		);
		if (hosts.length > 0 && !(await this.screeningAvailable())) return false;
		const held = await this.payoutGuard.payoutHeldHosts(manager, hosts);
		const now = await this.chainClock.now();
		let settled = true;
		for (const host of hosts) {
			if (scopedAbortSignal()?.aborted) return false;
			if (held.has(host.hostAddress)) continue;
			const outcome = await this.withdraw(payouts, host, now);
			if (outcome === WithdrawOutcome.SENT) {
				await this.requests.clearRefused(host.hostOrganizationId);
			}
			if (outcome === WithdrawOutcome.RETRY) settled = false;
		}
		const last = hosts.at(-1);
		await this.storeCursor(
			last && hosts.length === HOST_AUTO_WITHDRAW.BATCH_SIZE ? last : null
		);
		return settled;
	}

	private async cursor(): Promise<WithdrawableHostCursor | null> {
		const { hostOrganizationId, hostAddress } = await this.redis.hgetall(
			HOST_AUTO_WITHDRAW.CURSOR_KEY
		);
		return hostOrganizationId && hostAddress && isAddress(hostAddress)
			? { hostOrganizationId, hostAddress }
			: null;
	}

	private async storeCursor(
		cursor: WithdrawableHostCursor | null
	): Promise<void> {
		if (cursor === null) {
			await this.redis.del(HOST_AUTO_WITHDRAW.CURSOR_KEY);
			return;
		}
		const { hostOrganizationId, hostAddress } = cursor;
		await this.redis.hset(HOST_AUTO_WITHDRAW.CURSOR_KEY, {
			hostOrganizationId,
			hostAddress,
		});
	}

	private async screeningAvailable(): Promise<boolean> {
		try {
			await this.screening.assertAvailable(
				this.entityManager.fork(),
				LockMode.NONE
			);
			return true;
		} catch (error) {
			if (!(error instanceof ServiceUnavailableException)) throw error;
			this.logger.warn(
				'Automatic host withdrawals wait: the sanctions list is missing or stale, so payout addresses cannot be screened'
			);
			return false;
		}
	}

	private async withdraw(
		payouts: EscrowIdentity,
		host: WithdrawableHost,
		now: Date
	): Promise<WithdrawOutcome> {
		const { hostAddress, payoutWallet } = host;
		try {
			if (
				payoutWallet === null ||
				!payoutPinnedTo(projectedPayoutPin(host), payoutWallet, now) ||
				!payoutPinnedTo(
					await this.suppliers.payoutPin(hostAddress),
					payoutWallet,
					now
				)
			) {
				return WithdrawOutcome.REFUSED;
			}
			const screened = await this.screening.screenAddress(
				payoutWallet,
				host.hostOrganizationId
			);
			if (screened.strength !== null) return WithdrawOutcome.REFUSED;
			await this.transactions.send(
				SettlementTransactionKind.HOST_WITHDRAWAL,
				{
					to: payouts.contractAddress,
					data: encodeFunctionData({
						abi: snapflowSupplierPayoutsAbi,
						functionName: 'withdrawHost',
						args: [hostAddress],
					}),
				},
				{ hostAddress }
			);
			return WithdrawOutcome.SENT;
		} catch (error) {
			if (isChainUnreachable(error)) throw error;
			const refused =
				isDefinitiveRevert(error) || error instanceof RelayRefusedException;
			this.logger.warn(
				`Withdrawing the earnings of host ${hostAddress} failed; ${refused ? 'it was refused and waits for the next daily run' : 'it is repeated on the next operator pass'}: ${errorMessage(error)}`
			);
			return refused ? WithdrawOutcome.REFUSED : WithdrawOutcome.RETRY;
		}
	}
}
