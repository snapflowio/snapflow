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
import { type Address, getAddress } from 'viem';
import { FundingStateService } from '../../../billing/services/funding-state.service';
import type { FundingState } from '../../../billing/utils/funding/funding-state.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettingsService } from '../../../settings/services/settings.service';
import {
	type AutoTopUpDto,
	type AutoTopUpsDto,
	toAutoTopUpDto,
	toAutoTopUpTermsDto,
	type UpdateAutoTopUpDto,
} from '../../dto/auto-top-up/auto-top-up.dto';
import { AutoTopUp } from '../../entities/auto-top-up/auto-top-up.entity';
import { AutoTopUpStatus } from '../../enums/auto-top-up/auto-top-up-status.enum';
import {
	autoTopUpState,
	autoTopUpsState,
	type PayerAutoTopUpState,
} from '../../queries/auto-top-up/auto-top-up-state.query';
import {
	defaultTopUpTerms,
	type TopUpLevels,
	topUpBelow,
	topUpCoverage,
	topUpLevels,
} from '../../utils/auto-top-up/auto-top-up-funding.util';
import { configuredDepositRouter } from '../../utils/escrow/escrow-identity.util';

@Injectable()
export class AutoTopUpService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly fundingStates: FundingStateService
	) {}

	async list(organizationId: string): Promise<AutoTopUpsDto> {
		const manager = this.entityManager.fork();
		const { walletAddress, items } = await autoTopUpsState(
			manager,
			configuredDepositRouter(this.config),
			organizationId
		);
		const state = await this.fundingStates.of(manager, organizationId);
		const minimumDeposit = await this.minimumDeposit();
		const levels = topUpLevels(state, minimumDeposit);
		return {
			walletAddress,
			defaultTerms: toAutoTopUpTermsDto(
				defaultTopUpTerms(state, minimumDeposit)
			),
			requiredThreshold: levels.required.toString(),
			recommendedThreshold: levels.recommended.toString(),
			items: items.map((item) =>
				this.describe(item, walletAddress, state, levels)
			),
		};
	}

	async store(
		manager: EntityManager,
		organizationId: string,
		payerAddress: Address,
		userId: string,
		input: UpdateAutoTopUpDto
	): Promise<void> {
		const now = await databaseNow(manager);
		await manager.upsert(
			AutoTopUp,
			{
				organizationId,
				payerAddress,
				thresholdMicroUsd: input.threshold,
				pausedAt: input.paused ? now : null,
				...(input.paused ? {} : { enabledByUserId: userId }),
				updatedAt: now,
			},
			{
				onConflictFields: ['organizationId', 'payerAddress'],
				onConflictMergeFields: [
					'thresholdMicroUsd',
					'pausedAt',
					...(input.paused ? [] : (['enabledByUserId'] as const)),
					'updatedAt',
				],
			}
		);
	}

	async of(
		manager: EntityManager,
		organizationId: string,
		payerAddress: Address
	): Promise<AutoTopUpDto> {
		const { walletAddress, item } = await autoTopUpState(
			manager,
			configuredDepositRouter(this.config),
			organizationId,
			payerAddress
		);
		const state = await this.fundingStates.of(manager, organizationId);
		return this.describe(
			item,
			walletAddress,
			state,
			topUpLevels(state, await this.minimumDeposit())
		);
	}

	async status(
		manager: EntityManager,
		organizationId: string,
		payerAddress: Address
	): Promise<AutoTopUpStatus> {
		const { item } = await autoTopUpState(
			manager,
			configuredDepositRouter(this.config),
			organizationId,
			payerAddress
		);
		return item.status;
	}

	pause(organizationId: string, payer: Address): Promise<Date | null> {
		return this.entityManager.fork().transactional(async (manager) => {
			const now = await databaseNow(manager);
			const autoTopUp = { organizationId, payerAddress: getAddress(payer) };
			const paused = await manager.nativeUpdate(
				AutoTopUp,
				{ ...autoTopUp, pausedAt: null },
				{ pausedAt: now, updatedAt: now }
			);
			if (paused > 0) return now;
			const existing = await manager.findOne(AutoTopUp, autoTopUp, {
				fields: ['pausedAt'],
				disableIdentityMap: true,
			});
			return existing?.pausedAt ?? null;
		});
	}

	private async minimumDeposit(): Promise<MicroUsd> {
		const { minimumDepositCents } = await this.settings.get();
		return MicroUsd.fromCents(minimumDepositCents);
	}

	private describe(
		item: PayerAutoTopUpState,
		walletAddress: Address | null,
		state: FundingState,
		levels: TopUpLevels
	): AutoTopUpDto {
		return toAutoTopUpDto(
			item,
			walletAddress,
			item.limits && {
				topsUpBelow: topUpBelow(
					item.operation?.thresholdMicroUsd ?? null,
					levels
				),
				coverage: topUpCoverage(item.limits, state),
			}
		);
	}
}
