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
import { BILLING_LEDGER_RETENTION_SETTING } from '../../billing/entities/billing-ledger.triggers';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	TAX_RECORD_RETENTION_YEARS,
	TAX_YEAR_CLOSE_DAY,
} from '../constants/tax.constants';
import { HostTaxFiling } from '../entities/host-tax-filing.entity';
import { HostTaxForm } from '../entities/host-tax-form.entity';
import { HostTaxProfile } from '../entities/host-tax-profile.entity';
import { HostTaxYear } from '../entities/host-tax-year.entity';
import { TaxFormNoticeReason } from '../enums/tax-form-notice-reason.enum';
import { expireTaxForms, requestTaxForm } from '../queries/tax-profile.query';
import {
	CaptureScope,
	captureTaxYearForms,
	closeTaxYear,
} from '../queries/tax-return.query';
import {
	purgeableTaxOrganizations,
	refreshTaxYears,
	taxStandings,
	unrequestedTaxYears,
} from '../queries/tax-year.query';
import { formClears, formRequestDue, utcYear } from '../utils/tax-gate.util';
import {
	enqueueRecipientCopyNotice,
	enqueueTaxFormNotice,
} from '../utils/tax-notice.util';
import { lockTaxYear, settleReportable } from '../utils/tax-reportable.util';

@Injectable()
export class TaxThresholdService {
	private readonly logger = new Logger(TaxThresholdService.name);

	constructor(private readonly entityManager: EntityManager) {}

	async run(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const year = utcYear(now);
		await this.settlePastYear(manager, year - 1, now);
		await manager.transactional(async (transaction) => {
			await lockTaxYear(transaction, year);
			await refreshTaxYears(transaction, { year, organizationId: null }, year);
			await captureTaxYearForms(
				transaction,
				{ year, organizationId: null },
				CaptureScope.UNFILED
			);
			await settleReportable(transaction, { year, organizationId: null }, now);
		});
		await this.expire(manager, now);
		await this.request(manager, year, now);
	}

	async purge(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const organizationIds = await purgeableTaxOrganizations(
			manager,
			utcYear(now),
			TAX_RECORD_RETENTION_YEARS
		);
		if (organizationIds.length === 0) return;
		await manager.transactional(async (transaction) => {
			await transaction.execute('SELECT set_config(?, ?, true)', [
				BILLING_LEDGER_RETENTION_SETTING.name,
				BILLING_LEDGER_RETENTION_SETTING.value,
			]);
			await transaction.nativeDelete(HostTaxFiling, {
				organizationId: { $in: organizationIds },
			});
			await transaction.nativeDelete(HostTaxYear, {
				organizationId: { $in: organizationIds },
			});
			await transaction.nativeDelete(HostTaxForm, {
				organizationId: { $in: organizationIds },
			});
			await transaction.nativeDelete(HostTaxProfile, {
				organizationId: { $in: organizationIds },
			});
		});
		this.logger.log(
			`Deleted the tax records of ${organizationIds.length} organizations past their retention`
		);
	}

	private settlePastYear(
		manager: EntityManager,
		year: number,
		now: Date
	): Promise<void> {
		return manager.transactional(async (transaction) => {
			await lockTaxYear(transaction, year);
			await refreshTaxYears(
				transaction,
				{ year, organizationId: null },
				utcYear(now)
			);
			await captureTaxYearForms(
				transaction,
				{ year, organizationId: null },
				CaptureScope.PAST_UNFILED
			);
			await settleReportable(transaction, { year, organizationId: null }, now);
			if (now.getTime() < Date.UTC(year + 1, 0, TAX_YEAR_CLOSE_DAY)) return;
			for (const organizationId of await closeTaxYear(transaction, year, now)) {
				await enqueueRecipientCopyNotice(
					transaction,
					organizationId,
					year,
					now
				);
			}
		});
	}

	private async expire(manager: EntityManager, now: Date): Promise<void> {
		await manager.transactional(async (transaction) => {
			for (const organizationId of await expireTaxForms(transaction, now)) {
				await enqueueTaxFormNotice(
					transaction,
					organizationId,
					TaxFormNoticeReason.EXPIRED,
					utcYear(now),
					now
				);
			}
		});
	}

	private async request(
		manager: EntityManager,
		year: number,
		now: Date
	): Promise<void> {
		const standings = await taxStandings(
			manager,
			await unrequestedTaxYears(manager, year),
			year
		);
		for (const standing of standings) {
			if (formClears(standing, now) || !formRequestDue(standing)) {
				continue;
			}
			await manager.transactional(async (transaction) => {
				if (
					await requestTaxForm(transaction, standing.organizationId, year, now)
				) {
					await enqueueTaxFormNotice(
						transaction,
						standing.organizationId,
						TaxFormNoticeReason.REQUESTED,
						year,
						now
					);
				}
			});
		}
	}
}
