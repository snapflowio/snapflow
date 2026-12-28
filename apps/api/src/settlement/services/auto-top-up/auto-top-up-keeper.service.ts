/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	Inject,
	Injectable,
	Logger,
	ServiceUnavailableException,
} from '@nestjs/common';
import { type Address, erc20Abi, type PublicClient } from 'viem';
import { FundingNoticeKind } from '../../../billing/constants/funding.constants';
import { FundingNoticeEvent } from '../../../billing/events/funding-notice.event';
import { FundingStateService } from '../../../billing/services/funding-state.service';
import type { FundingState } from '../../../billing/utils/funding/funding-state.util';
import { isChainUnreachable } from '../../../common/utils/error/chain-unreachable.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { enqueueFundingNotice } from '../../../notification/utils/notice-outbox.util';
import { SettingsService } from '../../../settings/services/settings.service';
import {
	AUTO_TOP_UP_DEFERRED_REVERTS,
	AUTO_TOP_UP_FAILURE_REASONS,
	AUTO_TOP_UP_NO_DEPOSIT_ROOM_REVERT,
} from '../../constants/auto-top-up.constants';
import { FAILED_TRANSACTION_STATUSES } from '../../constants/router-operation.constants';
import { SANCTIONS_PROPERTY_DESCRIPTION } from '../../constants/sanctions.constants';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { AutoTopUp } from '../../entities/auto-top-up/auto-top-up.entity';
import { AutoTopUpFailure } from '../../enums/auto-top-up/auto-top-up-failure.enum';
import { AutoTopUpStatus } from '../../enums/auto-top-up/auto-top-up-status.enum';
import { SanctionsCaseSide } from '../../enums/sanctions/sanctions-case-side.enum';
import { SanctionsRejectionKind } from '../../enums/sanctions/sanctions-rejection-kind.enum';
import { SanctionsSubjectKind } from '../../enums/sanctions/sanctions-subject-kind.enum';
import { SettlementTransactionKind } from '../../enums/settlement-transaction-kind.enum';
import {
	type ActiveAutoTopUp,
	activeAutoTopUps,
} from '../../queries/auto-top-up/auto-top-up-state.query';
import {
	type AutoTopUpLimits,
	autoTopUpInFlight,
	autoTopUpStatus,
} from '../../utils/auto-top-up/auto-top-up.util';
import {
	type TopUpLevels,
	topUpDue,
	topUpLevels,
} from '../../utils/auto-top-up/auto-top-up-funding.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredDepositRouter } from '../../utils/escrow/escrow-identity.util';
import { EscrowWriterService } from '../escrow/escrow-writer.service';
import {
	RouterOperationService,
	RouterOutcome,
} from '../operator/router-operation.service';
import { SanctionsRejectionService } from '../sanctions/sanctions-rejection.service';
import { SanctionsSubjectService } from '../sanctions/sanctions-subject.service';
import { SanctionsScreeningService } from '../wallets/sanctions-screening.service';

interface AutoTopUpFailureRecord {
	failure: AutoTopUpFailure;
	attempted: boolean;
}

const TopUpOutcome = {
	SENT: 'sent',
	IDLE: 'idle',
	FAILED: 'failed',
} as const;

type TopUpOutcome = (typeof TopUpOutcome)[keyof typeof TopUpOutcome];

type SendResult =
	| { outcome: typeof TopUpOutcome.SENT | typeof TopUpOutcome.IDLE }
	| AutoTopUpFailureRecord;

@Injectable()
export class AutoTopUpKeeperService {
	private readonly logger = new Logger(AutoTopUpKeeperService.name);

	constructor(
		private readonly entityManager: EntityManager,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly fundingStates: FundingStateService,
		private readonly writer: EscrowWriterService,
		private readonly operations: RouterOperationService,
		private readonly screening: SanctionsScreeningService,
		private readonly subjects: SanctionsSubjectService,
		private readonly rejections: SanctionsRejectionService
	) {}

	async topUpDue(): Promise<void> {
		const active = await activeAutoTopUps(
			this.entityManager.fork(),
			configuredDepositRouter(this.config)
		);
		const byCustomer = new Map<Address, ActiveAutoTopUp[]>();
		for (const each of active) {
			byCustomer.set(each.walletAddress, [
				...(byCustomer.get(each.walletAddress) ?? []),
				each,
			]);
		}
		for (const payers of byCustomer.values()) {
			try {
				await this.topUpCustomer(payers);
			} catch (error) {
				if (isChainUnreachable(error)) throw error;
				if (error instanceof ServiceUnavailableException) {
					this.logger.warn(
						`Auto top-up of organization ${payers[0]?.organizationId} waits: ${error.message}`
					);
					continue;
				}
				this.logger.error(
					`Auto top-up of organization ${payers[0]?.organizationId} failed`,
					error
				);
			}
		}
	}

	private async topUpCustomer(payers: ActiveAutoTopUp[]): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const pending: ActiveAutoTopUp[] = [];
		for (const each of payers) {
			const last = await this.operations.lastTransactionStatus(
				manager,
				each.operation
			);
			if (last !== null && FAILED_TRANSACTION_STATUSES.has(last)) {
				await this.fail(manager, each, now, {
					failure: AutoTopUpFailure.TRANSACTION_FAILED,
					attempted: true,
				});
				continue;
			}
			if (autoTopUpInFlight(each.operation, each.limits)) return;
			pending.push(each);
		}
		if (pending.length === 0) return;
		const state = await this.fundingStates.of(
			manager,
			pending[0].organizationId
		);
		if (!state.escrow.walletReady) return;
		const { minimumDepositCents } = await this.settings.get();
		const levels = topUpLevels(state, MicroUsd.fromCents(minimumDepositCents));
		for (const each of pending) {
			const outcome = await this.topUp(manager, each, state, levels, now);
			if (outcome === TopUpOutcome.SENT) return;
		}
	}

	private async topUp(
		manager: EntityManager,
		active: ActiveAutoTopUp,
		state: FundingState,
		levels: TopUpLevels,
		now: Date
	): Promise<TopUpOutcome> {
		const { limits, operation } = active;
		if (
			this.operations.retryWaiting(operation, limits.termsSetAt, now) ||
			!topUpDue(limits, operation.thresholdMicroUsd, state, levels)
		) {
			return TopUpOutcome.IDLE;
		}
		if (await this.payerSanctioned(active)) {
			await this.fail(manager, active, now, {
				failure: AutoTopUpFailure.PAYER_SANCTIONED,
				attempted: false,
			});
			return TopUpOutcome.FAILED;
		}
		const shortfall = await this.fundingShortfall(
			active.payerAddress,
			active.limits
		);
		if (shortfall !== null) {
			await this.fail(manager, active, now, {
				failure: shortfall,
				attempted: false,
			});
			return TopUpOutcome.FAILED;
		}
		const sent = await this.send(active, now);
		if ('outcome' in sent) return sent.outcome;
		await this.fail(manager, active, now, sent);
		return TopUpOutcome.FAILED;
	}

	private async payerSanctioned({
		organizationId,
		payerAddress,
		limits,
		operation,
	}: ActiveAutoTopUp): Promise<boolean> {
		const screening = await this.screening.screenAddress(
			payerAddress,
			organizationId
		);
		if (screening.strength === null) return false;
		if (
			operation.failure === AutoTopUpFailure.PAYER_SANCTIONED &&
			autoTopUpStatus(operation, limits) === AutoTopUpStatus.FAILING
		) {
			return true;
		}
		await this.subjects.observe({
			kind: SanctionsSubjectKind.PAYER,
			reference: payerAddress.toLowerCase(),
			organizationId,
			side: SanctionsCaseSide.CUSTOMER,
			address: payerAddress,
		});
		await this.rejections.record({
			kind: SanctionsRejectionKind.TOP_UP,
			party: payerAddress,
			propertyDescription: SANCTIONS_PROPERTY_DESCRIPTION.TOP_UP,
			valueMicroUsd: limits.amountMicroUsd,
			organizationId,
		});
		return true;
	}

	private async fundingShortfall(
		payerAddress: Address,
		limits: AutoTopUpLimits
	): Promise<AutoTopUpFailure | null> {
		const usdc = {
			address: this.config.get('settlement.usdcAddress'),
			abi: erc20Abi,
		} as const;
		const [allowance, balance] = await Promise.all([
			this.client.readContract({
				...usdc,
				functionName: 'allowance',
				args: [
					payerAddress,
					this.config.get('settlement.depositRouterAddress'),
				],
			}),
			this.client.readContract({
				...usdc,
				functionName: 'balanceOf',
				args: [payerAddress],
			}),
		]);
		const amount = microUsd(limits.amountMicroUsd);
		if (balance < amount) return AutoTopUpFailure.BALANCE_TOO_LOW;
		return allowance < amount ? AutoTopUpFailure.ALLOWANCE_TOO_LOW : null;
	}

	private async send(
		{ organizationId, payerAddress, walletAddress, limits }: ActiveAutoTopUp,
		now: Date
	): Promise<SendResult> {
		const result = await this.operations.send({
			kind: SettlementTransactionKind.AUTO_TOP_UP,
			maximumRelayFee: microUsd(limits.maxRelayFeeMicroUsd),
			deferredReverts: AUTO_TOP_UP_DEFERRED_REVERTS,
			call: (relayFee) =>
				this.writer.autoTopUp(payerAddress, walletAddress, relayFee),
			markSent: async (manager, hash) => {
				await manager.nativeUpdate(
					AutoTopUp,
					{ organizationId, payerAddress },
					{
						lastAttemptAt: now,
						lastTransactionHash: hash,
						lastFailedAt: null,
						failure: null,
						updatedAt: now,
					}
				);
			},
		});
		switch (result.outcome) {
			case RouterOutcome.SENT:
				return { outcome: TopUpOutcome.SENT };
			case RouterOutcome.DEFERRED:
				return { outcome: TopUpOutcome.IDLE };
			case RouterOutcome.FEE_ABOVE_CAP:
				return {
					failure: AutoTopUpFailure.RELAY_FEE_ABOVE_CAP,
					attempted: true,
				};
			case RouterOutcome.REVERTED:
				return result.reason === AUTO_TOP_UP_NO_DEPOSIT_ROOM_REVERT
					? { failure: AutoTopUpFailure.NO_DEPOSIT_ROOM, attempted: false }
					: { failure: AutoTopUpFailure.REVERTED, attempted: true };
		}
	}

	private async fail(
		manager: EntityManager,
		{ organizationId, payerAddress, limits, operation }: ActiveAutoTopUp,
		now: Date,
		{ failure, attempted }: AutoTopUpFailureRecord
	): Promise<void> {
		const failing =
			autoTopUpStatus(operation, limits) === AutoTopUpStatus.FAILING;
		if (failing && operation.failure === failure && !attempted) return;
		await manager.transactional(async (transaction) => {
			await transaction.nativeUpdate(
				AutoTopUp,
				{ organizationId, payerAddress },
				{
					...(attempted ? { lastAttemptAt: now } : {}),
					lastFailedAt: now,
					failure,
					updatedAt: now,
				}
			);
			if (failing) return;
			await enqueueFundingNotice(
				transaction,
				new FundingNoticeEvent(
					organizationId,
					`auto-top-up:${organizationId}:${payerAddress}:${now.getTime()}`,
					{
						kind: FundingNoticeKind.AUTO_TOP_UP_FAILED,
						amountMicroUsd: limits.amountMicroUsd,
						reason: AUTO_TOP_UP_FAILURE_REASONS[failure],
					},
					now
				)
			);
		});
		this.logger.warn(
			`Auto top-up of organization ${organizationId} from ${payerAddress} failed: ${AUTO_TOP_UP_FAILURE_REASONS[failure]}`
		);
	}
}
