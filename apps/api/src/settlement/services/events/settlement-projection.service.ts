/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { type Address, isAddressEqual } from 'viem';
import { maxBigInt, minBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { EscrowBucket } from '../../enums/escrow/escrow-bucket.enum';
import { SettlementContract } from '../../enums/settlement-contract.enum';
import {
	claimedVoucherSigner,
	projectionAccount,
	projectionChannel,
	projectionContractState,
	projectionSigner,
} from '../../queries/escrow/escrow-projection-records.query';
import { escrowUnfrozenSeconds } from '../../queries/escrow/escrow-unfrozen-time.query';
import type {
	EscrowLog,
	EscrowLogOf,
	EscrowProjectionContext,
	ProjectedSettlementEvent,
	RouterLog,
	SettlementLog,
} from '../../types/escrow.types';
import {
	projectAccountSuspended,
	projectDeposited,
	projectDepositsDenied,
	projectSuspensionLifted,
	projectWithdrawalCancelled,
	projectWithdrawalRequested,
	projectWithdrawn,
} from '../../utils/escrow/account-projection.util';
import {
	projectAutoSweepDisabled,
	projectAutoSweepSet,
	projectSwept,
} from '../../utils/escrow/auto-sweep-projection.util';
import {
	projectAutoTopUpDisabled,
	projectAutoTopUpExecuted,
	projectAutoTopUpSet,
} from '../../utils/escrow/auto-top-up-projection.util';
import { nextClaimsFreeze } from '../../utils/escrow/claims-freeze.util';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { chainTimestamp } from '../../utils/escrow/escrow-event-record.util';
import {
	configuredEscrow,
	configuredPayouts,
} from '../../utils/escrow/escrow-identity.util';
import {
	adjustAmount,
	movement,
	projected,
} from '../../utils/escrow/escrow-projection.util';
import { chargedSignerBudget } from '../../utils/escrow/signer-budget.util';
import {
	projectSignerAuthorized,
	projectSignerLimitLowerScheduled,
	projectSignerLimitRaised,
	projectSignerRevoked,
	projectSignerThawed,
} from '../../utils/escrow/signer-projection.util';
import { SettlementTermsService } from '../chain/settlement-terms.service';
import { SettlementPayoutsProjectionService } from './settlement-payouts-projection.service';

@Injectable()
export class SettlementProjectionService {
	constructor(
		private readonly config: TypedConfigService,
		private readonly settlementTerms: SettlementTermsService,
		private readonly payoutsProjection: SettlementPayoutsProjectionService
	) {}

	apply(
		manager: EntityManager,
		{ contract, log }: SettlementLog,
		blockTimestamp: Date
	): Promise<ProjectedSettlementEvent> {
		const escrow = configuredEscrow(this.config);
		const context: EscrowProjectionContext = {
			manager,
			escrow,
			blockTimestamp,
			unfrozenAt: () => escrowUnfrozenSeconds(manager, escrow, blockTimestamp),
		};
		switch (contract) {
			case SettlementContract.ESCROW:
				return this.escrowEvent(context, log);
			case SettlementContract.ROUTER:
				return this.routerEvent(context, log);
			case SettlementContract.PAYOUTS:
				return this.payoutsProjection.apply(
					{
						manager,
						payouts: configuredPayouts(this.config),
						blockTimestamp,
					},
					log
				);
		}
	}

	private async escrowEvent(
		context: EscrowProjectionContext,
		log: EscrowLog
	): Promise<ProjectedSettlementEvent> {
		switch (log.eventName) {
			case 'Deposited':
				return projectDeposited(context, log);
			case 'WithdrawalRequested':
				return projectWithdrawalRequested(context, log);
			case 'WithdrawalCancelled':
				return projectWithdrawalCancelled(context, log);
			case 'Withdrawn':
				return projectWithdrawn(context, log);
			case 'Claimed':
				return this.claimed(context, log);
			case 'ClaimResult':
				return projected({
					customerAddress:
						(await projectionChannel(context, log.args.channelId))
							?.customerAddress ?? null,
					channelId: log.args.channelId,
				});
			case 'SignerAuthorized':
				return projectSignerAuthorized(context, log);
			case 'SignerLimitRaised':
				return projectSignerLimitRaised(context, log);
			case 'SignerLimitLowerScheduled':
				return projectSignerLimitLowerScheduled(context, log);
			case 'SignerThawed':
				return projectSignerThawed(context, log);
			case 'SignerRevoked':
				return projectSignerRevoked(context, log);
			case 'AccountSuspended':
				return projectAccountSuspended(context, log);
			case 'SuspensionLifted':
				return projectSuspensionLifted(context, log);
			case 'DepositsDenied':
			case 'DepositsAllowed':
				return projectDepositsDenied(context, log);
			case 'ClaimsFrozen': {
				const state = await projectionContractState(context);
				context.manager.assign(
					state,
					nextClaimsFreeze(
						state,
						context.blockTimestamp,
						chainTimestamp(log.args.until)
					)
				);
				return projected();
			}
			case 'ClaimLimitsSet':
			case 'DepositCapsSet':
				this.settlementTerms.invalidateGoverned();
				return projected();
			default:
				return projected();
		}
	}

	private async routerEvent(
		{ manager, escrow, blockTimestamp }: EscrowProjectionContext,
		log: RouterLog
	): Promise<ProjectedSettlementEvent> {
		switch (log.eventName) {
			case 'RoutedDeposit':
				return projected({ customerAddress: log.args.customer });
			case 'AutoTopUpSet':
				await projectAutoTopUpSet(manager, escrow, log);
				return projected({ customerAddress: log.args.customer });
			case 'AutoTopUpDisabled':
				await projectAutoTopUpDisabled(manager, escrow, log);
				return projected({ customerAddress: log.args.customer });
			case 'AutoTopUpExecuted':
				await projectAutoTopUpExecuted(manager, escrow, log, blockTimestamp);
				return projected({ customerAddress: log.args.customer });
			case 'AutoSweepSet':
				await projectAutoSweepSet(manager, escrow, log);
				return projected({ customerAddress: log.args.customer });
			case 'AutoSweepDisabled':
				await projectAutoSweepDisabled(manager, escrow, log);
				return projected({ customerAddress: log.args.customer });
			case 'Swept':
				await projectSwept(manager, escrow, log, blockTimestamp);
				return projected({ customerAddress: log.args.customer });
			default:
				return projected();
		}
	}

	private async claimed(
		context: EscrowProjectionContext,
		log: EscrowLogOf<'Claimed'>
	): Promise<ProjectedSettlementEvent> {
		const { channelId, customer, amount, cumulativeAmount } = log.args;
		const channel = await projectionChannel(context, channelId);
		if (channel) {
			channel.claimedMicroUsd = maxBigInt(
				microUsd(channel.claimedMicroUsd),
				cumulativeAmount
			).toString();
			channel.lastClaimedAt = context.blockTimestamp;
			const signer = await claimedVoucherSigner(
				context,
				channel,
				cumulativeAmount
			);
			if (signer && !isAddressEqual(signer, customer)) {
				await this.chargeSigner(context, signer, amount);
			}
		}
		const payer = await projectionAccount(context, customer);
		const fromFree = minBigInt(amount, microUsd(payer.freeMicroUsd));
		adjustAmount(payer, 'freeMicroUsd', -fromFree);
		adjustAmount(payer, 'pendingMicroUsd', fromFree - amount);
		if (microUsd(payer.pendingMicroUsd) === 0n) payer.withdrawalUnlockAt = null;
		return projected({
			customerAddress: customer,
			channelId,
			movements: [
				...movement(EscrowBucket.FREE, EscrowBucket.EXTERNAL, fromFree),
				...movement(
					EscrowBucket.PENDING,
					EscrowBucket.EXTERNAL,
					amount - fromFree
				),
			],
		});
	}

	private async chargeSigner(
		context: EscrowProjectionContext,
		signer: Address,
		amount: bigint
	): Promise<void> {
		const grant = await projectionSigner(context, signer);
		if (!grant) return;
		context.manager.assign(grant, {
			...chargedSignerBudget(grant, amount, await context.unfrozenAt()),
			spent: (microUsd(grant.spent) + amount).toString(),
		});
	}
}
