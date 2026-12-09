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
import { signerBudgetCapacity } from '@snapflow/contracts/escrow';
import { zeroAddress } from 'viem';
import { BASIS_POINTS_DENOMINATOR } from '../../../common/constants/money.constants';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { addDays, addSeconds } from '../../../common/utils/time.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettingsService } from '../../../settings/services/settings.service';
import { DELEGATION_SUGGESTION } from '../../constants/delegated-signer.constants';
import { SettlementErrorCode } from '../../constants/payment-channel.constants';
import { toEscrowWindowsDto } from '../../dto/escrow.dto';
import {
	type DelegatedSignerAuthorizationDto,
	type SignerScopeDto,
	toEscrowSignerGrantDto,
	type VoucherDelegationDto,
} from '../../dto/voucher-delegation.dto';
import { EscrowAccount } from '../../entities/escrow-account.entity';
import { PaymentWallet } from '../../entities/payment-wallet.entity';
import { PaymentWalletPurpose } from '../../enums/payment-wallet-purpose.enum';
import { committedHourlySpend } from '../../queries/committed-hourly-spend.query';
import { escrowUnfrozenSeconds } from '../../queries/escrow-unfrozen-time.query';
import { chainSeconds, microUsd } from '../../utils/escrow/escrow-amount.util';
import { configuredEscrow } from '../../utils/escrow/escrow-identity.util';
import { EscrowTermsService } from '../chain/escrow-terms.service';
import { DelegatedSignerService } from '../delegated-signer/delegated-signer.service';
import { ChainClockService } from '../escrow/chain-clock.service';

const ZERO = '0';

@Injectable()
export class VoucherDelegationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly escrowTerms: EscrowTermsService,
		private readonly delegatedSigners: DelegatedSignerService,
		private readonly chainClock: ChainClockService
	) {}

	async delegation(organizationId: string): Promise<VoucherDelegationDto> {
		const manager = this.entityManager.fork();
		const escrow = configuredEscrow(this.config);
		const chainNow = await this.chainClock.now();
		const wallet = await this.fundingWallet(manager, organizationId);
		const signer = wallet
			? await this.delegatedSigners.forCustomer(manager, wallet.address)
			: null;
		const grant = signer
			? await this.delegatedSigners.grant(manager, signer)
			: null;
		const hourly = await committedHourlySpend(manager, organizationId);
		return {
			chainId: escrow.chainId,
			escrowAddress: escrow.contractAddress,
			fundingWalletAddress: wallet?.address ?? null,
			windows: toEscrowWindowsDto(this.escrowTerms.windows),
			delegatedSignerAddress: signer?.signerAddress ?? null,
			delegatedSigner: grant
				? toEscrowSignerGrantDto(
						grant,
						await escrowUnfrozenSeconds(manager, escrow, chainNow),
						chainNow
					)
				: null,
			hourlySpendMicroUsd: hourly.toString(),
			suggestedSignerScope: await this.suggestedScope(
				manager,
				wallet,
				hourly,
				chainNow
			),
			chainNowSeconds: chainSeconds(chainNow).toString(),
		};
	}

	async authorize(
		organizationId: string
	): Promise<DelegatedSignerAuthorizationDto> {
		const manager = this.entityManager.fork();
		const wallet = await this.fundingWallet(manager, organizationId);
		if (!wallet) {
			throw new ConflictException({
				code: SettlementErrorCode.FUNDING_WALLET_REQUIRED,
				message: 'Link a funding wallet before delegating voucher signing',
			});
		}
		const { signer, bound } = await this.delegatedSigners.ensure(
			organizationId,
			wallet.address
		);
		if (bound) {
			throw new ConflictException({
				code: SettlementErrorCode.DELEGATED_SIGNER_ALREADY_AUTHORIZED,
				message:
					'The funding wallet already authorized its delegated signer; raise or lower its limit instead',
				signerAddress: signer.signerAddress,
			});
		}
		return manager.transactional(async (transaction) => {
			const now = await databaseNow(transaction);
			const chainNow = await this.chainClock.now();
			const proofDeadline = chainSeconds(
				addSeconds(chainNow, DELEGATION_SUGGESTION.proofLifetimeSeconds)
			);
			const proof = await this.delegatedSigners.signProof(
				transaction,
				signer,
				proofDeadline,
				now
			);
			return {
				signerAddress: signer.signerAddress,
				proofDeadline: proofDeadline.toString(),
				proof,
				suggestedScope: await this.suggestedScope(
					transaction,
					wallet,
					await committedHourlySpend(transaction, organizationId),
					chainNow
				),
			};
		});
	}

	private fundingWallet(
		manager: EntityManager,
		organizationId: string
	): Promise<PaymentWallet | null> {
		return manager.findOne(PaymentWallet, {
			organizationId,
			purpose: PaymentWalletPurpose.FUNDING,
		});
	}

	private async suggestedScope(
		manager: EntityManager,
		wallet: PaymentWallet | null,
		hourly: bigint,
		chainNow: Date
	): Promise<SignerScopeDto> {
		const { delegatedSignerMinimumHourlyCapCents } = await this.settings.get();
		const hourlyCap = maxBigInt(
			MicroUsd.fromCents(delegatedSignerMinimumHourlyCapCents).toBigInt(),
			(hourly * DELEGATION_SUGGESTION.hourlyCapHeadroomBasisPoints) /
				BASIS_POINTS_DENOMINATOR
		);
		const account = wallet
			? await manager.findOne(EscrowAccount, {
					...configuredEscrow(this.config),
					address: wallet.address,
				})
			: null;
		return {
			hourlyCap: hourlyCap.toString(),
			spendCap: maxBigInt(
				signerBudgetCapacity(hourlyCap),
				microUsd(account?.freeMicroUsd ?? ZERO)
			).toString(),
			expiry: chainSeconds(
				addDays(chainNow, DELEGATION_SUGGESTION.expiryDays)
			).toString(),
			host: zeroAddress,
		};
	}
}
