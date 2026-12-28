/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { SettingsService } from '../../settings/services/settings.service';
import { STORAGE_BACKFILL_HOURS } from '../constants/billing.constants';
import { BillingProfile } from '../entities/billing-profile.entity';
import { OrganizationFunding } from '../entities/organization-funding.entity';
import { StorageCharge } from '../entities/storage-charge.entity';
import {
	type LastStorageCharge,
	lastStorageCharges,
} from '../queries/storage-charge.query';
import { type StoredBytes, storedBytes } from '../queries/stored-bytes.query';
import type { StorageChargeChannel } from '../types/storage-charge.types';
import {
	chargeConsumptionTax,
	chargedConsumptionTax,
	UNCHARGED,
} from '../utils/billing-profile/line-consumption-tax.util';
import {
	type FundingStop,
	fundingStop,
	storedDataDeleteAt,
} from '../utils/funding/funding-stop.util';
import { storagePosting } from '../utils/ledger/billing-storage-posting.util';
import { storageHourFee, utcHourStart } from '../utils/storage-fee.util';
import { BillingLedgerService } from './ledger/billing-ledger.service';

function firstDueHour(
	last: LastStorageCharge | undefined,
	currentHour: Date
): number {
	if (!last) return currentHour.getTime();
	const next = last.serviceHour.getTime() + MILLISECONDS_PER_HOUR;
	const resumesAt =
		last.storedBytes > 0n
			? currentHour.getTime() - STORAGE_BACKFILL_HOURS * MILLISECONDS_PER_HOUR
			: currentHour.getTime();
	return Math.max(next, resumesAt);
}

function dueHours(
	last: LastStorageCharge | undefined,
	currentHour: Date
): Date[] {
	const first = firstDueHour(last, currentHour);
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

function withEmptiedStorage(
	stored: readonly StoredBytes[],
	last: ReadonlyMap<string, LastStorageCharge>,
	stopped: ReadonlySet<string>
): StoredBytes[] {
	const storing = new Set(stored.map(({ organizationId }) => organizationId));
	const emptied = [...last]
		.filter(
			([organizationId, charge]) =>
				!storing.has(organizationId) &&
				(charge.storedBytes > 0n ||
					(charge.owedMicroUsd.isPositive() && !stopped.has(organizationId)))
		)
		.map(([organizationId]) => ({ organizationId, storedBytes: 0n }));
	return [...stored, ...emptied];
}

function hourFee(
	hourlyFee: MicroUsd,
	serviceHour: Date,
	stop: FundingStop | null
): MicroUsd {
	return stop && serviceHour >= storedDataDeleteAt(stop)
		? MicroUsd.ZERO
		: hourlyFee;
}

@Injectable()
export class StorageBillingService {
	private readonly logger = new Logger(StorageBillingService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		private readonly ledger: BillingLedgerService
	) {}

	async chargeDueHours(channel: StorageChargeChannel): Promise<void> {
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
		const last = await lastStorageCharges(manager);
		const organizations = withEmptiedStorage(
			await storedBytes(manager),
			last,
			stopped
		);
		const rate = BigInt((await this.settings.get()).storageMicroUsdPerGibMonth);
		let failed = 0;
		for (const organization of organizations) {
			scopedAbortSignal()?.throwIfAborted();
			if (
				dueHours(last.get(organization.organizationId), currentHour).length ===
				0
			) {
				continue;
			}
			try {
				await this.entityManager
					.fork()
					.transactional((transaction) =>
						this.charge(
							transaction,
							channel,
							organization,
							currentHour,
							storageHourFee(organization.storedBytes, rate)
						)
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
		channel: StorageChargeChannel,
		{ organizationId, storedBytes }: StoredBytes,
		currentHour: Date,
		hourlyFee: MicroUsd
	): Promise<void> {
		const stop = fundingStop(
			await manager.findOne(
				OrganizationFunding,
				{ organizationId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			)
		);
		const last = (await lastStorageCharges(manager, organizationId)).get(
			organizationId
		);
		const chargeable =
			!stop && (await channel.chargeable(manager, organizationId));
		if (!chargeable && storedBytes === 0n && last?.storedBytes === 0n) return;
		const profile = await manager.findOne(BillingProfile, { organizationId });
		let owed = last?.owedMicroUsd ?? MicroUsd.ZERO;
		let charged = MicroUsd.ZERO;
		for (const serviceHour of dueHours(last, currentHour)) {
			const due = owed.add(hourFee(hourlyFee, serviceHour, stop));
			const amount = chargeable ? due : MicroUsd.ZERO;
			const tax = amount.isPositive()
				? chargeConsumptionTax(profile, serviceHour)
				: UNCHARGED;
			const charge = manager.create(StorageCharge, {
				organizationId,
				serviceHour,
				storedBytes: storedBytes.toString(),
				amountMicroUsd: amount.toString(),
				owedMicroUsd: due.subtract(amount).toString(),
				...tax,
			});
			await manager.flush();
			if (amount.isPositive()) {
				const taxMicroUsd = chargedConsumptionTax(amount, tax);
				await this.ledger.post(
					manager,
					storagePosting(charge, owed, taxMicroUsd)
				);
				charged = charged.add(amount).add(taxMicroUsd);
			}
			owed = due.subtract(amount);
		}
		if (charged.isPositive()) {
			await channel.record(manager, {
				organizationId,
				chargedMicroUsd: charged,
				at: await databaseNow(manager),
			});
		}
	}
}
