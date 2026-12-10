/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { SettingsService } from '../../settings/services/settings.service';
import {
	STOPPED_STORAGE_HOUR_FEE,
	STORAGE_BACKFILL_HOURS,
} from '../constants/billing.constants';
import { OrganizationFunding } from '../entities/organization-funding.entity';
import { StorageCharge } from '../entities/storage-charge.entity';
import { lastStorageChargeHours } from '../queries/storage-charge.query';
import { type StoredBytes, storedBytes } from '../queries/stored-bytes.query';
import { storagePosting } from '../utils/ledger/billing-storage-posting.util';
import { storageHourFee, utcHourStart } from '../utils/storage-fee.util';
import { BillingLedgerService } from './ledger/billing-ledger.service';

function dueHours(lastCharged: Date | undefined, currentHour: Date): Date[] {
	const earliest =
		currentHour.getTime() - STORAGE_BACKFILL_HOURS * MILLISECONDS_PER_HOUR;
	const first = lastCharged
		? Math.max(lastCharged.getTime() + MILLISECONDS_PER_HOUR, earliest)
		: currentHour.getTime();
	const hours: Date[] = [];
	for (
		let hour = first;
		hour <= currentHour.getTime();
		hour += MILLISECONDS_PER_HOUR
	) {
		hours.push(new Date(hour));
	}
	return hours;
}

@Injectable()
export class StorageBillingService {
	private readonly logger = new Logger(StorageBillingService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		private readonly ledger: BillingLedgerService
	) {}

	async chargeDueHours(): Promise<void> {
		const manager = this.entityManager.fork();
		const currentHour = utcHourStart(await databaseNow(manager));
		const stopped = new Set(
			(
				await manager.find(
					OrganizationFunding,
					{ computeStoppedAt: { $ne: null } },
					{ fields: ['organizationId'] }
				)
			).map(({ organizationId }) => organizationId)
		);
		const stored = await storedBytes(manager);
		if (stored.length === 0) return;
		const lastCharged = await lastStorageChargeHours(
			manager,
			stored.map(({ organizationId }) => organizationId)
		);
		const rate = BigInt((await this.settings.get()).storageMicroUsdPerGibMonth);
		let failed = 0;
		for (const organization of stored) {
			scopedAbortSignal()?.throwIfAborted();
			const hours = dueHours(
				lastCharged.get(organization.organizationId),
				currentHour
			);
			if (hours.length === 0) continue;
			const amountMicroUsd = stopped.has(organization.organizationId)
				? STOPPED_STORAGE_HOUR_FEE.toString()
				: storageHourFee(organization.storedBytes, rate).toString();
			try {
				await this.entityManager
					.fork()
					.transactional((transaction) =>
						this.charge(transaction, organization, hours, amountMicroUsd)
					);
			} catch (error) {
				failed += 1;
				this.logger.error(
					`Charging the storage hours of organization ${organization.organizationId} failed`,
					error
				);
			}
		}
		if (failed > 0) {
			throw new Error(
				`${failed} organizations' storage hours could not be charged; they are retried on the next run`
			);
		}
	}

	private async charge(
		manager: EntityManager,
		organization: StoredBytes,
		hours: readonly Date[],
		amountMicroUsd: string
	): Promise<void> {
		const charges = hours.map((serviceHour) =>
			manager.create(StorageCharge, {
				organizationId: organization.organizationId,
				serviceHour,
				storedBytes: organization.storedBytes.toString(),
				amountMicroUsd,
			})
		);
		await manager.flush();
		if (BigInt(amountMicroUsd) === 0n) return;
		for (const charge of charges) {
			await this.ledger.post(manager, storagePosting(charge));
		}
	}
}
