/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { StorageBillingService } from '../../../billing/services/storage-billing.service';
import type {
	StorageChargeChannel,
	StorageCharged,
} from '../../../billing/types/storage-charge.types';
import { ChargeKind } from '../../enums/channels/charge-kind.enum';
import { PaymentChannelService } from '../channels/payment-channel.service';

@Injectable()
export class PlatformServiceBillerService implements StorageChargeChannel {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly storage: StorageBillingService,
		private readonly channels: PaymentChannelService
	) {}

	get em(): EntityManager {
		return this.entityManager;
	}

	@CreateRequestContext()
	async billPlatformServices(): Promise<void> {
		await this.storage.chargeDueHours(this);
	}

	chargeable(manager: EntityManager, organizationId: string): Promise<boolean> {
		return this.channels.chargeable(manager, organizationId);
	}

	async record(
		manager: EntityManager,
		{ organizationId, chargedMicroUsd, at }: StorageCharged
	): Promise<void> {
		await this.channels.recordCharge(manager, {
			kind: ChargeKind.STORAGE,
			organizationId,
			chargedMicroUsd: chargedMicroUsd.toBigInt(),
			at,
		});
	}
}
