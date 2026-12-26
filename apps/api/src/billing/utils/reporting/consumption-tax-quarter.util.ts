/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	CONSUMPTION_TAX_QUARTER_PATTERN,
	MONTHS_PER_QUARTER,
} from '../../constants/consumption-tax-report.constants';

export interface ConsumptionTaxQuarter {
	from: Date;
	to: Date;
}

export function quarterLabel(at: Date): string {
	const quarter = Math.floor(at.getUTCMonth() / MONTHS_PER_QUARTER) + 1;
	return `${at.getUTCFullYear()}-Q${quarter}`;
}

export function quartersBefore(from: Date, quarters: number): Date {
	return new Date(
		Date.UTC(
			from.getUTCFullYear(),
			from.getUTCMonth() - quarters * MONTHS_PER_QUARTER
		)
	);
}

export function quarterPeriod(quarter: string): ConsumptionTaxQuarter {
	const match = CONSUMPTION_TAX_QUARTER_PATTERN.exec(quarter);
	if (!match) throw new Error(`${quarter} is not a quarter`);
	const year = Number(match[1]);
	const firstMonth = (Number(match[2]) - 1) * MONTHS_PER_QUARTER;
	return {
		from: new Date(Date.UTC(year, firstMonth)),
		to: new Date(Date.UTC(year, firstMonth + MONTHS_PER_QUARTER)),
	};
}
