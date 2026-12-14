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
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { SettingsService } from '../../../settings/services/settings.service';
import {
	AUTO_TOP_UP_DEFAULT_MAX_RELAY_FEE_MICRO_USD,
	AUTO_TOP_UP_DEFAULT_TIMES_PER_DAY,
} from '../../constants/auto-top-up.constants';
import {
	type AutoTopUpDto,
	type AutoTopUpsDto,
	type AutoTopUpTermsDto,
	toAutoTopUpDto,
	toAutoTopUpsDto,
	type UpdateAutoTopUpDto,
} from '../../dto/auto-top-up.dto';
import { AutoTopUp } from '../../entities/auto-top-up.entity';
import {
	autoTopUpState,
	autoTopUpsState,
} from '../../queries/auto-top-up-state.query';
import { autoTopUpMinInterval } from '../../utils/auto-top-up/auto-top-up.util';
import { configuredDepositRouter } from '../../utils/escrow/escrow-identity.util';

@Injectable()
export class AutoTopUpService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService
	) {}

	async list(organizationId: string): Promise<AutoTopUpsDto> {
		const state = await autoTopUpsState(
			this.entityManager.fork(),
			configuredDepositRouter(this.config),
			organizationId
		);
		return toAutoTopUpsDto(state, await this.defaultTerms());
	}

	async update(
		organizationId: string,
		payer: Address,
		userId: string,
		input: UpdateAutoTopUpDto
	): Promise<AutoTopUpDto> {
		const payerAddress = getAddress(payer);
		await this.entityManager.fork().transactional(async (manager) => {
			const now = await databaseNow(manager);
			await manager.upsert(
				AutoTopUp,
				input.paused
					? { organizationId, payerAddress, pausedAt: now, updatedAt: now }
					: {
							organizationId,
							payerAddress,
							pausedAt: null,
							enabledByUserId: userId,
							updatedAt: now,
						},
				{
					onConflictFields: ['organizationId', 'payerAddress'],
					onConflictMergeFields: input.paused
						? ['pausedAt', 'updatedAt']
						: ['pausedAt', 'enabledByUserId', 'updatedAt'],
				}
			);
		});
		const { walletAddress, item } = await autoTopUpState(
			this.entityManager.fork(),
			configuredDepositRouter(this.config),
			organizationId,
			payerAddress
		);
		return toAutoTopUpDto(item, walletAddress);
	}

	private async defaultTerms(): Promise<AutoTopUpTermsDto> {
		const { minimumDepositCents } = await this.settings.get();
		const minimum = MicroUsd.fromCents(minimumDepositCents).toString();
		const timesPerDay = AUTO_TOP_UP_DEFAULT_TIMES_PER_DAY;
		return {
			amount: minimum,
			threshold: minimum,
			maxRelayFee: AUTO_TOP_UP_DEFAULT_MAX_RELAY_FEE_MICRO_USD.toString(),
			minInterval: autoTopUpMinInterval(timesPerDay),
			timesPerDay,
		};
	}
}
