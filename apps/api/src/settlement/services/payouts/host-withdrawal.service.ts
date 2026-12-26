/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { apiError } from '../../../common/utils/error/api-error.util';
import { addSeconds } from '../../../common/utils/time.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import {
	HOST_WITHDRAWAL_REFUSAL,
	HOST_WITHDRAWAL_REQUEST,
} from '../../constants/host-payouts.constants';
import type { HostWithdrawalStatusDto } from '../../dto/payouts/host-withdrawal-status.dto';
import { HostWithdrawalState } from '../../enums/payouts/host-withdrawal-state.enum';
import { PayoutReadiness } from '../../enums/payouts/payout-readiness.enum';
import { SettlementTransactionStatus } from '../../enums/settlement-transaction-status.enum';
import {
	type LatestHostWithdrawal,
	latestHostWithdrawals,
} from '../../queries/payouts/latest-host-withdrawals.query';
import { readyPayoutWallet } from '../../queries/payouts/payout-wallet.query';
import { configuredPayouts } from '../../utils/escrow/escrow-identity.util';
import {
	payoutPinnedTo,
	projectedPayoutPin,
} from '../../utils/payouts/effective-payout.util';
import { SanctionsPayoutGuardService } from '../sanctions/sanctions-payout-guard.service';
import { HostWithdrawalQueueService } from './host-withdrawal-queue.service';
import { PayoutReadinessService } from './payout-readiness.service';
import { SupplierAccountService } from './supplier-account.service';

const FAILED_STATUSES: ReadonlySet<SettlementTransactionStatus> = new Set([
	SettlementTransactionStatus.REVERTED,
	SettlementTransactionStatus.DROPPED,
]);

const MINIMUM = MicroUsd.fromCents(HOST_WITHDRAWAL_REQUEST.MINIMUM_CENTS);

function isUnderway({ status, recorded }: LatestHostWithdrawal): boolean {
	return (
		status === SettlementTransactionStatus.PENDING ||
		(status === SettlementTransactionStatus.SUCCEEDED && !recorded)
	);
}

interface WithdrawalFacts {
	inProgress: boolean;
	readiness: PayoutReadiness;
	reachesMinimum: boolean;
	payable: boolean;
}

function withdrawalState(facts: WithdrawalFacts): HostWithdrawalState {
	if (facts.readiness === PayoutReadiness.BLOCKED) {
		return HostWithdrawalState.HELD;
	}
	if (facts.inProgress) return HostWithdrawalState.IN_PROGRESS;
	if (facts.readiness === PayoutReadiness.NOT_SET_UP) {
		return HostWithdrawalState.PAYOUT_WALLET_MISSING;
	}
	if (!facts.reachesMinimum) return HostWithdrawalState.BELOW_MINIMUM;
	return facts.payable
		? HostWithdrawalState.READY
		: HostWithdrawalState.PAYOUT_WALLET_PENDING;
}

@Injectable()
export class HostWithdrawalService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly suppliers: SupplierAccountService,
		private readonly readiness: PayoutReadinessService,
		private readonly payoutGuard: SanctionsPayoutGuardService,
		private readonly queue: HostWithdrawalQueueService
	) {}

	async status(organizationId: string): Promise<HostWithdrawalStatusDto> {
		const manager = this.entityManager.fork();
		const queued = await this.queue.has(organizationId);
		const now = await databaseNow(manager);
		const [accounts, payoutWallet, readiness, latest, refused] =
			await Promise.all([
				this.suppliers.projectedForOrganization(organizationId, manager),
				readyPayoutWallet(manager, organizationId),
				this.readiness.forOrganization(organizationId, manager),
				latestHostWithdrawals(
					manager,
					configuredPayouts(this.config),
					organizationId,
					addSeconds(now, -HOST_WITHDRAWAL_REQUEST.OUTCOME_SECONDS)
				),
				this.queue.wasRefused(organizationId),
			]);
		const reaching = accounts.filter(
			({ availableMicroUsd }) => BigInt(availableMicroUsd) >= MINIMUM.toBigInt()
		);
		const payable = reaching.filter((account) =>
			payoutPinnedTo(projectedPayoutPin(account), payoutWallet, now)
		);
		const state = withdrawalState({
			inProgress: queued || [...latest.values()].some(isUnderway),
			readiness,
			reachesMinimum: reaching.length > 0,
			payable: payable.length > 0,
		});
		return {
			state,
			amountMicroUsd: MicroUsd.sum(
				payable.map((account) => MicroUsd.parse(account.availableMicroUsd))
			).toString(),
			minimumMicroUsd: MINIMUM.toString(),
			lastAttemptFailed:
				state === HostWithdrawalState.READY &&
				(refused ||
					payable.some(({ hostAddress }) => {
						const withdrawal = latest.get(hostAddress);
						return (
							withdrawal !== undefined && FAILED_STATUSES.has(withdrawal.status)
						);
					})),
		};
	}

	async request(organizationId: string): Promise<HostWithdrawalStatusDto> {
		const status = await this.status(organizationId);
		if (status.state === HostWithdrawalState.IN_PROGRESS) return status;
		if (status.state === HostWithdrawalState.READY) {
			await this.queue.add(organizationId);
			return {
				...status,
				state: HostWithdrawalState.IN_PROGRESS,
				lastAttemptFailed: false,
			};
		}
		if (status.state === HostWithdrawalState.HELD) {
			await this.recordRejection(organizationId);
		}
		const { code, message } = HOST_WITHDRAWAL_REFUSAL[status.state];
		throw new ConflictException(apiError(code, message));
	}

	private async recordRejection(organizationId: string): Promise<void> {
		const accounts =
			await this.suppliers.projectedForOrganization(organizationId);
		for (const { availableMicroUsd, hostAddress } of accounts) {
			if (BigInt(availableMicroUsd) === 0n) continue;
			await this.payoutGuard.withdrawalRefused(hostAddress);
		}
	}
}
