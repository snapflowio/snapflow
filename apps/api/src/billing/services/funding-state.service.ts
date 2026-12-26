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
import { MicroUsd } from '../../common/values/micro-usd.value';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { SettingsService } from '../../settings/services/settings.service';
import { escrowFunding } from '../../settlement/queries/funds/escrow-funding.query';
import { ChainClockService } from '../../settlement/services/escrow/chain-clock.service';
import { configuredEscrow } from '../../settlement/utils/escrow/escrow-identity.util';
import { OrganizationFunding } from '../entities/organization-funding.entity';
import { consumptionTaxRate } from '../queries/billing-profile.query';
import { platformOwed } from '../queries/platform-owed.query';
import { workloadBurn } from '../queries/price-burn.query';
import { storedBytes } from '../queries/stored-bytes.query';
import { volumeHourlyBurn } from '../queries/volume-burn.query';
import {
	type FundingState,
	fundingState,
} from '../utils/funding/funding-state.util';
import { storageHourFee } from '../utils/storage-fee.util';

@Injectable()
export class FundingStateService {
	constructor(
		private readonly settings: SettingsService,
		private readonly config: TypedConfigService,
		private readonly chainClock: ChainClockService
	) {}

	async of(
		manager: EntityManager,
		organizationId: string
	): Promise<FundingState> {
		const stored = await manager.findOne(OrganizationFunding, {
			organizationId,
		});
		const chainNow = await this.chainClock.now();
		const taxRateBasisPoints = await consumptionTaxRate(
			manager,
			organizationId,
			chainNow
		);
		return fundingState({
			chainNow,
			escrow: await escrowFunding(
				manager,
				configuredEscrow(this.config),
				organizationId,
				chainNow
			),
			placementPrices: await workloadBurn(manager, {
				customerOrganizationId: organizationId,
			}),
			volumeMicroUsdPerHour: await volumeHourlyBurn(manager, {
				customerOrganizationId: organizationId,
			}),
			storageMicroUsdPerHour: await this.storageBurn(manager, organizationId),
			...(await platformOwed(manager, organizationId, taxRateBasisPoints)),
			resumeMicroUsd:
				MicroUsd.parseNullable(stored?.resumeMicroUsd ?? null) ?? MicroUsd.ZERO,
			taxRateBasisPoints,
		});
	}

	private async storageBurn(
		manager: EntityManager,
		organizationId: string
	): Promise<MicroUsd> {
		const [stored] = await storedBytes(manager, organizationId);
		if (!stored) return MicroUsd.ZERO;
		const { storageMicroUsdPerGibMonth } = await this.settings.get();
		return storageHourFee(
			stored.storedBytes,
			BigInt(storageMicroUsdPerGibMonth)
		);
	}
}
