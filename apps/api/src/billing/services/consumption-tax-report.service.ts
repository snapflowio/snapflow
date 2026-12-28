/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { CONSUMPTION_TAX_REGISTRATION_THRESHOLDS } from '@snapflow/schemas/billing/constants/consumption-tax.constants';
import { csvDocument } from '@snapflow/schemas/common/utils/csv.util';
import { CONSUMPTION_TAX_REMITTANCE_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { MICRO_USD_PER_USD } from '../../common/constants/money.constants';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	CONSUMPTION_TAX_CSV_COLUMN,
	CONSUMPTION_TAX_CSV_SECTION,
	CONSUMPTION_TAX_REMITTANCE,
	CONSUMPTION_TAX_REPORT_CONTENT_TYPE,
	CONSUMPTION_TAX_REPORT_FILENAME_PREFIX,
	CONSUMPTION_TAX_REPORT_PROVISIONAL_SUFFIX,
	CONSUMPTION_TAX_THRESHOLD_WINDOW_MONTHS,
	ConsumptionTaxRemittanceErrorCode,
} from '../constants/consumption-tax-report.constants';
import type { ConsumptionTaxReportDto } from '../dto/consumption-tax-report.dto';
import { ConsumptionTaxFiling } from '../entities/consumption-tax-filing.entity';
import {
	pendingTaxedCharges,
	untaxedConsumerRevenue,
} from '../queries/consumption-tax-report.query';
import { consumptionTaxReturn } from '../queries/consumption-tax-return.query';
import { quarterPeriod } from '../utils/reporting/consumption-tax-quarter.util';
import { returnTaxMicroUsd } from '../utils/reporting/consumption-tax-return.util';

const CSV_EXTENSION = '.csv';

export interface ConsumptionTaxRegistrationRevenue {
	readonly country: string;
	readonly revenueUsd: number;
}

function microUsdToUsd(value: string): bigint {
	return MicroUsd.parse(value).toBigInt() / MICRO_USD_PER_USD;
}

@Injectable()
export class ConsumptionTaxReportService {
	constructor(private readonly entityManager: EntityManager) {}

	report(quarter: string): Promise<ConsumptionTaxReportDto> {
		return this.reportIn(this.entityManager.fork(), quarter);
	}

	file(quarter: string, userId: string): Promise<ConsumptionTaxReportDto> {
		return this.entityManager.fork().transactional(async (manager) => {
			await lockAdvisoryKey(
				manager,
				CONSUMPTION_TAX_REMITTANCE.LOCK_KEY,
				CONSUMPTION_TAX_REMITTANCE_LOCK_NAMESPACE
			);
			const now = await databaseNow(manager);
			if (quarterPeriod(quarter).to > now) {
				throw new ConflictException({
					code: ConsumptionTaxRemittanceErrorCode.PERIOD_OPEN,
					message: `${quarter} has not ended; its return can be filed once the quarter is over`,
				});
			}
			const { filedAt, figures } = await consumptionTaxReturn(manager, quarter);
			if (filedAt === null) {
				manager.create(ConsumptionTaxFiling, {
					id: randomUUID(),
					quarter,
					figures,
					taxMicroUsd: returnTaxMicroUsd(figures).toString(),
					filedByUserId: userId,
					createdAt: now,
				});
				await manager.flush();
			}
			return this.reportIn(manager, quarter);
		});
	}

	async csv(quarter: string) {
		const report = await this.report(quarter);
		const blank = {
			[CONSUMPTION_TAX_CSV_COLUMN.REGION]: '',
			[CONSUMPTION_TAX_CSV_COLUMN.RATE]: '',
			[CONSUMPTION_TAX_CSV_COLUMN.TAX]: '',
			[CONSUMPTION_TAX_CSV_COLUMN.CUSTOMERS]: '',
		};
		const rows = [
			...report.taxed.map((row) => ({
				...blank,
				[CONSUMPTION_TAX_CSV_COLUMN.SECTION]: CONSUMPTION_TAX_CSV_SECTION.TAXED,
				[CONSUMPTION_TAX_CSV_COLUMN.PERIOD]: quarter,
				[CONSUMPTION_TAX_CSV_COLUMN.COUNTRY]: row.country,
				[CONSUMPTION_TAX_CSV_COLUMN.RATE]: String(row.rateBasisPoints),
				[CONSUMPTION_TAX_CSV_COLUMN.NET]: row.netMicroUsd,
				[CONSUMPTION_TAX_CSV_COLUMN.TAX]: row.taxMicroUsd,
				[CONSUMPTION_TAX_CSV_COLUMN.CUSTOMERS]: String(row.customers),
			})),
			...report.corrections.map((row) => ({
				...blank,
				[CONSUMPTION_TAX_CSV_COLUMN.SECTION]:
					CONSUMPTION_TAX_CSV_SECTION.CORRECTION,
				[CONSUMPTION_TAX_CSV_COLUMN.PERIOD]: row.period,
				[CONSUMPTION_TAX_CSV_COLUMN.COUNTRY]: row.country,
				[CONSUMPTION_TAX_CSV_COLUMN.RATE]: String(row.rateBasisPoints),
				[CONSUMPTION_TAX_CSV_COLUMN.NET]: row.netMicroUsd,
				[CONSUMPTION_TAX_CSV_COLUMN.TAX]: row.taxMicroUsd,
			})),
			...report.untaxedConsumers.map((row) => ({
				...blank,
				[CONSUMPTION_TAX_CSV_COLUMN.SECTION]:
					CONSUMPTION_TAX_CSV_SECTION.UNTAXED,
				[CONSUMPTION_TAX_CSV_COLUMN.PERIOD]: quarter,
				[CONSUMPTION_TAX_CSV_COLUMN.COUNTRY]: row.country,
				[CONSUMPTION_TAX_CSV_COLUMN.REGION]: row.region ?? '',
				[CONSUMPTION_TAX_CSV_COLUMN.NET]: row.netMicroUsd,
			})),
		];
		const provisional =
			report.filedAt === null ? CONSUMPTION_TAX_REPORT_PROVISIONAL_SUFFIX : '';
		return {
			body: Buffer.from(
				csvDocument(rows, {
					byteOrderMark: true,
					columns: Object.values(CONSUMPTION_TAX_CSV_COLUMN),
				})
			),
			contentType: CONSUMPTION_TAX_REPORT_CONTENT_TYPE,
			filename: `${CONSUMPTION_TAX_REPORT_FILENAME_PREFIX}-${quarter}${provisional}${CSV_EXTENSION}`,
		};
	}

	async registrationDueRevenue(
		now: Date
	): Promise<ConsumptionTaxRegistrationRevenue[]> {
		const from = new Date(now);
		from.setUTCMonth(
			from.getUTCMonth() - CONSUMPTION_TAX_THRESHOLD_WINDOW_MONTHS
		);
		const revenue = await untaxedConsumerRevenue(
			this.entityManager.fork(),
			from,
			now
		);
		return CONSUMPTION_TAX_REGISTRATION_THRESHOLDS.map((threshold) => {
			const total = revenue
				.filter(({ country }) => country === threshold.country)
				.reduce((sum, row) => sum + microUsdToUsd(row.netMicroUsd), 0n);
			const reached = total > 0n && total >= BigInt(threshold.yearlyRevenueUsd);
			return {
				country: threshold.country,
				revenueUsd: reached ? Number(total) : 0,
			};
		});
	}

	private async reportIn(
		manager: EntityManager,
		quarter: string
	): Promise<ConsumptionTaxReportDto> {
		const { from, to } = quarterPeriod(quarter);
		const { filedAt, figures } = await consumptionTaxReturn(manager, quarter);
		return {
			quarter,
			periodStart: from.toISOString(),
			periodEnd: to.toISOString(),
			filedAt: filedAt?.toISOString() ?? null,
			pendingCharges: await pendingTaxedCharges(manager, to),
			...figures,
			taxMicroUsd: returnTaxMicroUsd(figures).toString(),
			untaxedConsumers: await untaxedConsumerRevenue(manager, from, to),
		};
	}
}
