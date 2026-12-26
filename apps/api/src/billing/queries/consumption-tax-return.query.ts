/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { CONSUMPTION_TAX_CORRECTION_WINDOW_QUARTERS } from '../constants/consumption-tax-report.constants';
import type { ConsumptionTaxReturnFigures } from '../dto/consumption-tax-report.dto';
import { ConsumptionTaxFiling } from '../entities/consumption-tax-filing.entity';
import {
	quarterLabel,
	quarterPeriod,
	quartersBefore,
} from '../utils/reporting/consumption-tax-quarter.util';
import { provisionalReturnFigures } from '../utils/reporting/consumption-tax-return.util';
import { consumptionTaxByQuarter } from './consumption-tax-report.query';

export interface ConsumptionTaxReturn {
	filedAt: Date | null;
	figures: ConsumptionTaxReturnFigures;
}

export async function consumptionTaxReturn(
	manager: EntityManager,
	quarter: string
): Promise<ConsumptionTaxReturn> {
	const filing = await manager.findOne(ConsumptionTaxFiling, { quarter });
	if (filing) return { filedAt: filing.createdAt, figures: filing.figures };
	const { from, to } = quarterPeriod(quarter);
	const windowStart = quartersBefore(
		from,
		CONSUMPTION_TAX_CORRECTION_WINDOW_QUARTERS
	);
	const filings = await manager.find(ConsumptionTaxFiling, {
		quarter: { $gte: quarterLabel(windowStart) },
	});
	return {
		filedAt: null,
		figures: provisionalReturnFigures(
			quarter,
			await consumptionTaxByQuarter(manager, windowStart, to),
			filings
		),
	};
}
