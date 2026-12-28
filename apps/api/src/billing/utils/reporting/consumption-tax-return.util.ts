/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ConsumptionTaxReturnFigures } from '../../dto/consumption-tax-report.dto';
import type { QuarterConsumptionTaxRow } from '../../queries/consumption-tax-report.query';

interface FiledReturn {
	readonly quarter: string;
	readonly figures: ConsumptionTaxReturnFigures;
}

interface Amounts {
	net: bigint;
	tax: bigint;
}

type Correction = ConsumptionTaxReturnFigures['corrections'][number];

const KEY_SEPARATOR = '|';

const rowKey = (period: string, country: string, rateBasisPoints: number) =>
	[period, country, rateBasisPoints].join(KEY_SEPARATOR);

function add(
	totals: Map<string, Amounts>,
	key: string,
	netMicroUsd: string,
	taxMicroUsd: string
): void {
	const current = totals.get(key) ?? { net: 0n, tax: 0n };
	totals.set(key, {
		net: current.net + BigInt(netMicroUsd),
		tax: current.tax + BigInt(taxMicroUsd),
	});
}

function declaredAmounts(
	filings: readonly FiledReturn[]
): Map<string, Amounts> {
	const declared = new Map<string, Amounts>();
	for (const { quarter, figures } of filings) {
		for (const row of figures.taxed) {
			add(
				declared,
				rowKey(quarter, row.country, row.rateBasisPoints),
				row.netMicroUsd,
				row.taxMicroUsd
			);
		}
		for (const row of figures.corrections) {
			add(
				declared,
				rowKey(row.period, row.country, row.rateBasisPoints),
				row.netMicroUsd,
				row.taxMicroUsd
			);
		}
	}
	return declared;
}

function corrections(
	quarter: string,
	settled: readonly QuarterConsumptionTaxRow[],
	filings: readonly FiledReturn[]
): Correction[] {
	const correctable = new Set(
		filings.map((filing) => filing.quarter).filter((filed) => filed < quarter)
	);
	const declared = declaredAmounts(filings);
	const current = new Map<string, Amounts>();
	const rows = new Map<
		string,
		Omit<Correction, 'netMicroUsd' | 'taxMicroUsd'>
	>();
	for (const row of settled) {
		const key = rowKey(row.quarter, row.country, row.rateBasisPoints);
		add(current, key, row.netMicroUsd, row.taxMicroUsd);
		rows.set(key, {
			period: row.quarter,
			country: row.country,
			rateBasisPoints: row.rateBasisPoints,
		});
	}
	for (const { quarter: filed, figures } of filings) {
		const declaredRows = [
			...figures.taxed.map((row) => ({ ...row, period: filed })),
			...figures.corrections,
		];
		for (const row of declaredRows) {
			rows.set(rowKey(row.period, row.country, row.rateBasisPoints), {
				period: row.period,
				country: row.country,
				rateBasisPoints: row.rateBasisPoints,
			});
		}
	}
	return [...rows.entries()]
		.filter(([, row]) => correctable.has(row.period))
		.map(([key, row]) => {
			const now = current.get(key) ?? { net: 0n, tax: 0n };
			const before = declared.get(key) ?? { net: 0n, tax: 0n };
			return {
				...row,
				netMicroUsd: (now.net - before.net).toString(),
				taxMicroUsd: (now.tax - before.tax).toString(),
			};
		})
		.filter((row) => row.netMicroUsd !== '0' || row.taxMicroUsd !== '0')
		.sort(
			(left, right) =>
				left.period.localeCompare(right.period) ||
				left.country.localeCompare(right.country) ||
				left.rateBasisPoints - right.rateBasisPoints
		);
}

export function provisionalReturnFigures(
	quarter: string,
	settled: readonly QuarterConsumptionTaxRow[],
	filings: readonly FiledReturn[]
): ConsumptionTaxReturnFigures {
	return {
		taxed: settled
			.filter((row) => row.quarter === quarter)
			.map(({ quarter: _, ...row }) => row),
		corrections: corrections(quarter, settled, filings),
	};
}

export function returnTaxMicroUsd(
	figures: ConsumptionTaxReturnFigures
): bigint {
	return [...figures.taxed, ...figures.corrections].reduce(
		(total, { taxMicroUsd }) => total + BigInt(taxMicroUsd),
		0n
	);
}
