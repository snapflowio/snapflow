/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DECIMAL_STRING_PATTERN } from '@snapflow/schemas/common/constants/string-patterns.constants';
import { MILLISECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import {
	type CsvRow,
	csvDocument,
} from '@snapflow/schemas/common/utils/csv.util';
import { decimalScale, fixed } from '../../../common/utils/fixed-point.util';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import {
	BILLING_EXPORT_FOCUS_VERSION,
	BillingEvidenceStatus,
	BillingLineCategory,
} from '../../constants/billing.constants';
import type { BillingLineItemDto } from '../../dto/billing-line-item.dto';
import { BillingResourceKind } from '../../enums/billing-resource-kind.enum';
import { utcBillingMonth } from '../billing-period.util';

const QUANTITY_DECIMAL_PLACES = 9;
const QUANTITY_SCALE = decimalScale(QUANTITY_DECIMAL_PLACES);
const SNAPFLOW_PROVIDER = 'Snapflow';

const CHARGE_EXPORT = {
	[BillingLineCategory.COMPUTE]: {
		description: 'Snapflow compute usage',
		unit: 'workload-hour',
		serviceCategory: 'Compute',
		serviceName: 'Snapflow Compute',
		serviceSubcategory: 'Virtual Machine',
		skuMeter: 'Workload Runtime',
	},
	[BillingLineCategory.STORAGE]: {
		description: 'Snapflow stopped workload disk',
		unit: 'stopped-workload-hour',
		serviceCategory: 'Storage',
		serviceName: 'Snapflow Storage',
		serviceSubcategory: 'Block Storage',
		skuMeter: 'Stopped Workload Disk',
	},
} as const satisfies Record<BillingLineCategory, Record<string, string>>;

const VOLUME_EXPORT = {
	...CHARGE_EXPORT[BillingLineCategory.STORAGE],
	description: 'Snapflow volume',
	unit: 'volume-hour',
	skuMeter: 'Volume Disk',
} as const;

const RESOURCE_TYPE = {
	[BillingResourceKind.SERVICE]: 'Service',
	[BillingResourceKind.SANDBOX]: 'Sandbox',
	[BillingResourceKind.VOLUME]: 'Volume',
	[BillingResourceKind.OTHER]: 'Other',
} as const satisfies Record<BillingResourceKind, string>;

export function billingExportRow(
	line: BillingLineItemDto,
	accountName: string
): CsvRow {
	const billingPeriod = utcBillingMonth(new Date(line.periodStart));
	const { resource } = line;
	const charge =
		resource.kind === BillingResourceKind.VOLUME
			? VOLUME_EXPORT
			: CHARGE_EXPORT[line.category];
	const consumedQuantity = consumedQuantityOf(line);
	const effectiveCost = microUsdToUsd(line.effectiveMicroUsd);
	const grossCost = microUsdToUsd(line.amountMicroUsd);
	const posted = line.evidenceStatus === BillingEvidenceStatus.CORROBORATED;
	return {
		BilledCost: posted ? effectiveCost : '0',
		BillingAccountId: line.customerOrganizationId,
		BillingAccountName: accountName,
		BillingCurrency: 'USD',
		BillingPeriodEnd: billingPeriod.end.toISOString(),
		BillingPeriodStart: billingPeriod.start.toISOString(),
		ChargeCategory: 'Usage',
		ChargeClass: '',
		ChargeDescription: `${charge.description} (${line.resourceSku})`,
		ChargeFrequency: 'Usage-Based',
		ChargePeriodEnd: line.periodEnd,
		ChargePeriodStart: line.periodStart,
		ConsumedQuantity: consumedQuantity,
		ConsumedUnit: charge.unit,
		ContractedCost: grossCost,
		EffectiveCost: effectiveCost,
		InvoiceId: '',
		InvoiceIssuer: SNAPFLOW_PROVIDER,
		ListCost: grossCost,
		PricingCategory: 'Standard',
		PricingCurrency: 'USD',
		PricingQuantity: consumedQuantity,
		PricingUnit: charge.unit,
		Provider: line.hostOrganizationId ?? SNAPFLOW_PROVIDER,
		Publisher: SNAPFLOW_PROVIDER,
		ResourceId: resource.id ?? '',
		ResourceName: resource.name ?? resource.id ?? '',
		ResourceType: RESOURCE_TYPE[resource.kind],
		ServiceCategory: charge.serviceCategory,
		ServiceName: charge.serviceName,
		ServiceSubcategory: charge.serviceSubcategory,
		SkuId: line.resourceSku,
		SkuMeter: charge.skuMeter,
		SubAccountId: resource.project?.id ?? '',
		SubAccountName: resource.project?.name ?? '',
		x_SnapflowAdjustmentCost: microUsdToUsd(line.adjustmentMicroUsd),
		x_SnapflowContentDigest: line.contentDigest,
		x_SnapflowEvidenceStatus: line.evidenceStatus,
		x_SnapflowFocusVersion: BILLING_EXPORT_FOCUS_VERSION,
		x_SnapflowLineItemId: line.id,
		x_SnapflowPlacementPriceId: line.placementPriceId ?? '',
		x_SnapflowQuantities: line.quantities
			? JSON.stringify(line.quantities)
			: '',
		x_SnapflowRawConsumedQuantities: JSON.stringify(line.consumedQuantities),
		x_SnapflowSourceId: line.sourceId,
		x_SnapflowSourceType: line.sourceType,
	};
}

export async function* billingExportRows(
	pages: AsyncIterable<readonly BillingLineItemDto[]>,
	accountName: string
): AsyncGenerator<CsvRow> {
	for await (const page of pages) {
		yield* page.map((line) => billingExportRow(line, accountName));
	}
}

export async function* billingExportCsv(
	pages: AsyncIterable<readonly BillingLineItemDto[]>,
	accountName: string
): AsyncGenerator<string> {
	let header: { columns: string[]; text: string } | null = null;
	for await (const page of pages) {
		const rows = page.map((line) => billingExportRow(line, accountName));
		const [first] = rows;
		if (!first) continue;
		if (header === null) {
			const columns = Object.keys(first);
			header = { columns, text: csvDocument([], { columns }) };
			yield header.text;
		}
		yield csvDocument(rows, { columns: header.columns }).slice(
			header.text.length
		);
	}
}

function consumedQuantityOf(line: BillingLineItemDto): string {
	return ratio(
		BigInt(readQuantity(line.consumedQuantities, 'durationMillis')),
		BigInt(MILLISECONDS_PER_HOUR)
	);
}

function readQuantity(
	quantities: BillingLineItemDto['consumedQuantities'],
	name: string
): string {
	const value = Reflect.get(quantities, name);
	if (typeof value !== 'string' || !DECIMAL_STRING_PATTERN.test(value)) {
		throw new Error(`Billing export quantity ${name} is invalid`);
	}
	return value;
}

function microUsdToUsd(value: string): string {
	if (!/^-?\d+$/.test(value)) {
		throw new Error('Billing export cost is invalid');
	}
	return MicroUsd.parse(value).toUsd();
}

function ratio(numerator: bigint, denominator: bigint): string {
	if (numerator < 0n || denominator <= 0n) {
		throw new Error('Billing export ratio is invalid');
	}
	return fixed(
		(numerator * QUANTITY_SCALE) / denominator,
		QUANTITY_DECIMAL_PLACES,
		{
			trimTrailingZeros: true,
		}
	);
}
