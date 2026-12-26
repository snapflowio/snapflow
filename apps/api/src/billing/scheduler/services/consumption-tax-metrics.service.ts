/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Injectable,
	Logger,
	type OnApplicationBootstrap,
	type OnModuleDestroy,
} from '@nestjs/common';
import type { BatchObservableCallback } from '@opentelemetry/api';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { errorMessage } from '../../../common/utils/error/error.util';
import {
	METRIC_ATTRIBUTE,
	METRIC_NAME,
	METRIC_UNIT,
} from '../../../infra/metrics/constants/metrics.constants';
import { lazyInstrument } from '../../../infra/metrics/utils/snapflow-meter.util';
import {
	CONSUMPTION_TAX_OBLIGATIONS_REFRESH_SECONDS,
	ConsumptionTaxReturnState,
} from '../../constants/consumption-tax-report.constants';
import {
	ConsumptionTaxRemittanceService,
	type OpenConsumptionTaxReturn,
} from '../../services/consumption-tax-remittance.service';
import {
	type ConsumptionTaxRegistrationRevenue,
	ConsumptionTaxReportService,
} from '../../services/consumption-tax-report.service';

interface ConsumptionTaxObligations {
	readonly readAt: number;
	readonly registrations: readonly ConsumptionTaxRegistrationRevenue[];
	readonly openReturns: readonly OpenConsumptionTaxReturn[];
}

const obligationInstruments = lazyInstrument((meter) => ({
	meter,
	registrationDue: meter.createObservableGauge(
		METRIC_NAME.CONSUMPTION_TAX_REGISTRATION_DUE_REVENUE,
		{
			description:
				'Consumer revenue without VAT of the last 12 months in a country whose registration threshold it reached, in USD; 0 while below the threshold',
			unit: METRIC_UNIT.USD,
		}
	),
	returnsOpen: meter.createObservableGauge(
		METRIC_NAME.CONSUMPTION_TAX_RETURNS_OPEN,
		{
			description:
				'Ended quarters whose VAT return is not filed, or is filed and not fully paid, by state',
			unit: METRIC_UNIT.RETURNS,
		}
	),
	returnDeadline: meter.createObservableGauge(
		METRIC_NAME.CONSUMPTION_TAX_RETURN_DEADLINE,
		{
			description:
				'Unix time of the earliest filing and payment deadline among the open VAT returns; absent when no return is open',
			unit: METRIC_UNIT.SECONDS,
		}
	),
}));

@Injectable()
export class ConsumptionTaxMetricsService
	implements OnApplicationBootstrap, OnModuleDestroy
{
	private readonly logger = new Logger(ConsumptionTaxMetricsService.name);

	private obligations: ConsumptionTaxObligations | null = null;

	constructor(
		private readonly reports: ConsumptionTaxReportService,
		private readonly remittances: ConsumptionTaxRemittanceService
	) {}

	private readonly observe: BatchObservableCallback = async (result) => {
		const { registrationDue, returnsOpen, returnDeadline } =
			obligationInstruments();
		const { registrations, openReturns } = await this.current();
		for (const { country, revenueUsd } of registrations) {
			result.observe(registrationDue, revenueUsd, {
				[METRIC_ATTRIBUTE.TAX_COUNTRY]: country,
			});
		}
		for (const state of Object.values(ConsumptionTaxReturnState)) {
			result.observe(
				returnsOpen,
				openReturns.filter((open) => open.state === state).length,
				{ [METRIC_ATTRIBUTE.RETURN_STATE]: state }
			);
		}
		if (openReturns.length > 0) {
			result.observe(
				returnDeadline,
				Math.min(...openReturns.map(({ deadline }) => deadline.getTime())) /
					MILLISECONDS_PER_SECOND
			);
		}
	};

	onApplicationBootstrap(): void {
		const { meter, ...instruments } = obligationInstruments();
		meter.addBatchObservableCallback(this.observe, Object.values(instruments));
	}

	onModuleDestroy(): void {
		const { meter, ...instruments } = obligationInstruments();
		meter.removeBatchObservableCallback(
			this.observe,
			Object.values(instruments)
		);
	}

	private async current(): Promise<ConsumptionTaxObligations> {
		const known = this.obligations;
		const refreshAfter =
			CONSUMPTION_TAX_OBLIGATIONS_REFRESH_SECONDS * MILLISECONDS_PER_SECOND;
		if (known && Date.now() - known.readAt < refreshAfter) return known;
		try {
			const now = new Date();
			this.obligations = {
				readAt: now.getTime(),
				registrations: await this.reports.registrationDueRevenue(now),
				openReturns: await this.remittances.openReturns(now),
			};
			return this.obligations;
		} catch (error) {
			if (!known) throw error;
			this.logger.warn(
				`Could not refresh the VAT obligations; the last known ones stay reported: ${errorMessage(error)}`
			);
			return known;
		}
	}
}
