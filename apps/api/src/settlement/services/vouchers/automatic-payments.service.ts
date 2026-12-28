/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { Address } from 'viem';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { EscrowSigner } from '../../entities/delegated-signer/escrow-signer.entity';
import { VoucherLimit } from '../../enums/vouchers/voucher-limit.enum';
import { AutomaticPaymentsRequiredException } from '../../exceptions/automatic-payments-required.exception';
import { activeDelegatedSigner } from '../../queries/delegated-signer/delegated-signer.query';
import { escrowUnfrozenSeconds } from '../../queries/escrow/escrow-unfrozen-time.query';
import { accountRefusal } from '../../queries/vouchers/account-refusal.query';
import { committedHourlySpend } from '../../queries/vouchers/committed-hourly-spend.query';
import { signerOutstanding } from '../../queries/vouchers/signer-outstanding.query';
import { teamWalletAddress } from '../../queries/wallets/team-wallet-owners.query';
import type {
	AdmissionSignerLimit,
	AutomaticPaymentsGap,
} from '../../types/automatic-payments.types';
import type { EscrowIdentity } from '../../types/escrow.types';
import { microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import {
	signerBudgetRemaining,
	signerHourlyCapNow,
} from '../../utils/escrow/signer-budget.util';
import { checkGrant } from '../../utils/vouchers/signer-grant.util';
import { ChainClockService } from '../escrow/chain-clock.service';

interface AdmissionTerms {
	escrow: EscrowIdentity;
	organizationId: string;
	customerAddress: Address;
	at: Date;
	hourlySpendMicroUsd: bigint;
}

@Injectable()
export class AutomaticPaymentsService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly chainClock: ChainClockService
	) {}

	async gap(
		manager: EntityManager,
		organizationId: string
	): Promise<AutomaticPaymentsGap | null> {
		const escrow = configuredEscrow(this.config);
		const customerAddress = await teamWalletAddress(
			manager,
			escrow,
			organizationId
		);
		if (!customerAddress) return null;
		const hourlySpendMicroUsd = await committedHourlySpend(
			manager,
			organizationId
		);
		const signer = await this.admissionLimit(manager, {
			escrow,
			organizationId,
			customerAddress,
			at: await this.chainClock.now(),
			hourlySpendMicroUsd,
		});
		if (!signer) return null;
		return {
			limit: signer.limit,
			hourlyCapMicroUsd: signer.hourlyCapMicroUsd,
			spendCapMicroUsd: signer.grant ? microUsd(signer.grant.spendCap) : null,
			hourlySpendMicroUsd,
			expiresAt:
				signer.limit === VoucherLimit.SIGNER_EXPIRED
					? (signer.grant?.expiresAt ?? null)
					: null,
		};
	}

	async assertSignable(organizationId: string): Promise<void> {
		const gap = await this.gap(
			this.entityManager.fork({ keepTransactionContext: true }),
			organizationId
		);
		if (gap) throw new AutomaticPaymentsRequiredException(gap);
	}

	private async admissionLimit(
		manager: EntityManager,
		terms: AdmissionTerms
	): Promise<AdmissionSignerLimit | null> {
		const { escrow, customerAddress, at } = terms;
		const delegated = await activeDelegatedSigner(
			manager,
			escrow,
			customerAddress
		);
		const grant = delegated
			? await manager.findOne(EscrowSigner, {
					chainId: escrow.chainId,
					contractAddress: escrow.contractAddress,
					signerAddress: delegated.signerAddress,
					customerAddress,
				})
			: null;
		const refusal = await accountRefusal(manager, terms, at);
		if (refusal !== null) {
			return { limit: refusal, grant, hourlyCapMicroUsd: null };
		}
		const check = checkGrant(grant, at);
		if (check.limit !== null) {
			return { limit: check.limit, grant, hourlyCapMicroUsd: null };
		}
		const usable = check.usable;
		const hourlyCap = signerHourlyCapNow(
			usable,
			await escrowUnfrozenSeconds(manager, escrow, at)
		);
		if (hourlyCap < terms.hourlySpendMicroUsd) {
			return {
				limit: VoucherLimit.SIGNER_CAP,
				grant,
				hourlyCapMicroUsd: hourlyCap,
			};
		}
		const budget = maxBigInt(
			0n,
			signerBudgetRemaining(usable) -
				(await signerOutstanding(manager, usable, null))
		);
		return budget < terms.hourlySpendMicroUsd
			? {
					limit: VoucherLimit.SIGNER_BUDGET,
					grant,
					hourlyCapMicroUsd: hourlyCap,
				}
			: null;
	}
}
