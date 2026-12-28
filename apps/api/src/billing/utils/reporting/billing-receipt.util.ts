/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CsvRow } from '@snapflow/schemas/common/utils/csv.util';
import {
	MICRO_USD_PER_CENT,
	MICRO_USD_PER_USD,
} from '../../../common/constants/money.constants';
import { MicroUsd } from '../../../common/values/micro-usd.value';
import { BillingLedgerSourceType } from '../../constants/billing.constants';
import {
	RECEIPT_NUMBER,
	RECEIPT_USD_DECIMALS,
	ReceiptPaymentKind,
} from '../../constants/billing-receipt.constants';
import type {
	BillingReceiptDto,
	BillingReceiptSummaryDto,
} from '../../dto/billing-receipt.dto';
import type { BillingResourceDto } from '../../dto/billing-resource.dto';
import type { BillingStatementDto } from '../../dto/billing-statement.dto';
import type { BillingReceipt } from '../../entities/billing-receipt.entity';
import { BillingResourceKind } from '../../enums/billing-resource-kind.enum';
import type { StatementEscrowPaymentRow } from '../../queries/billing-statement.query';
import type { ReceiptConsumptionTaxRow } from '../../queries/consumption-tax-report.query';
import type { BillingReceiptContent } from '../../types/billing-receipt.types';
import { parseStatementMonth } from './billing-statement.util';

const SEQUENCE_PAD = '0';
const HALF_CENT_MICRO_USD = MICRO_USD_PER_CENT / 2n;
const CENTS_PER_USD = MICRO_USD_PER_USD / MICRO_USD_PER_CENT;
const NEGATIVE_SIGN = '-';
const DECIMAL_POINT = '.';
const GROUPING_LOCALE = 'en-US';

const RECEIPT_CSV_COLUMN = {
	RECEIPT: 'Receipt',
	SECTION: 'Section',
	DESCRIPTION: 'Description',
	REFERENCE: 'Reference',
	AMOUNT: 'Amount (USD)',
} as const;

export const RECEIPT_CHARGE_LABEL = {
	COMPUTE: 'Compute for services and sandboxes',
	DISKS: 'Volumes and disks of stopped services and sandboxes',
	STORAGE: 'Snapflow storage',
	REFUNDS: 'Refunds',
	NET: 'Total before VAT',
	TOTAL: 'Total',
} as const;

const PERCENT_BASIS_POINTS = 100;

export function receiptTaxLabel(
	tax: Pick<ReceiptConsumptionTaxRow, 'country' | 'rateBasisPoints'>
): string {
	return `VAT ${tax.rateBasisPoints / PERCENT_BASIS_POINTS}% (${tax.country})`;
}

export const RECEIPT_BALANCE_LABEL = {
	OPENING: 'Escrow balance at the start of the month',
	DEPOSITS: 'Deposits',
	WITHDRAWALS: 'Withdrawals',
	PAID: 'Paid to Snapflow',
	ADJUSTMENTS: 'Other adjustments',
	CLOSING: 'Escrow balance at the end of the month',
} as const;

export const RECEIPT_PAYMENT_LABEL = {
	[ReceiptPaymentKind.DEPOSIT]: 'Deposit',
	[ReceiptPaymentKind.WITHDRAWAL]: 'Withdrawal',
} as const satisfies Record<ReceiptPaymentKind, string>;

const RECEIPT_SECTION = {
	CHARGE: 'Charge',
	TOTAL: 'Total',
	BALANCE: 'Escrow balance',
	PAYMENT: 'Payment',
	USAGE: 'Usage',
} as const;

const RECEIPT_RESOURCE_LABEL = {
	[BillingResourceKind.SERVICE]: 'Service',
	[BillingResourceKind.SANDBOX]: 'Sandbox',
	[BillingResourceKind.VOLUME]: 'Volume',
	[BillingResourceKind.OTHER]: 'Other usage',
} as const satisfies Record<BillingResourceKind, string>;

interface ReceiptNetwork {
	name: string;
	explorerUrl: string | null;
}

function receiptNumber(sequence: number, issuedAt: Date): string {
	return [
		RECEIPT_NUMBER.PREFIX,
		issuedAt.getUTCFullYear(),
		String(sequence).padStart(RECEIPT_NUMBER.SEQUENCE_DIGITS, SEQUENCE_PAD),
	].join(RECEIPT_NUMBER.SEPARATOR);
}

function paymentKind(sourceType: string): ReceiptPaymentKind {
	return sourceType === BillingLedgerSourceType.ESCROW_DEPOSIT
		? ReceiptPaymentKind.DEPOSIT
		: ReceiptPaymentKind.WITHDRAWAL;
}

export function receiptContent(
	statement: BillingStatementDto,
	payments: readonly StatementEscrowPaymentRow[],
	network: ReceiptNetwork,
	taxes: readonly ReceiptConsumptionTaxRow[]
): BillingReceiptContent {
	const { customer } = statement;
	const refunds = MicroUsd.parse(customer.refundsMicroUsd).subtract(
		MicroUsd.sum(
			taxes.map(({ refundedTaxMicroUsd }) =>
				MicroUsd.parse(refundedTaxMicroUsd)
			)
		)
	);
	const net = MicroUsd.parse(customer.usageMicroUsd)
		.add(MicroUsd.parse(customer.storageMicroUsd))
		.subtract(refunds);
	const consumptionTaxes = taxes.map((tax) => ({
		country: tax.country,
		rateBasisPoints: tax.rateBasisPoints,
		taxMicroUsd: MicroUsd.parse(tax.taxMicroUsd)
			.subtract(MicroUsd.parse(tax.refundedTaxMicroUsd))
			.toString(),
	}));
	return {
		computeMicroUsd: customer.computeMicroUsd,
		disksMicroUsd: customer.disksMicroUsd,
		storageMicroUsd: customer.storageMicroUsd,
		refundsMicroUsd: refunds.toString(),
		netMicroUsd: net.toString(),
		consumptionTaxes,
		totalMicroUsd: net
			.add(
				MicroUsd.sum(
					consumptionTaxes.map(({ taxMicroUsd }) => MicroUsd.parse(taxMicroUsd))
				)
			)
			.toString(),
		openingEscrowMicroUsd: customer.openingEscrowMicroUsd,
		depositsMicroUsd: customer.depositsMicroUsd,
		withdrawalsMicroUsd: customer.withdrawalsMicroUsd,
		paidMicroUsd: customer.paidMicroUsd,
		closingEscrowMicroUsd: customer.closingEscrowMicroUsd,
		usageByResource: customer.usageByResource,
		payments: payments.map((payment) => ({
			kind: paymentKind(payment.sourceType),
			occurredAt: payment.effectiveAt.toISOString(),
			amountMicroUsd: payment.amountMicroUsd.absolute().toString(),
			transactionHash: payment.transactionHash,
		})),
		networkName: network.name,
		explorerUrl: network.explorerUrl,
	};
}

export function receiptSummary(
	receipt: BillingReceipt
): BillingReceiptSummaryDto {
	const period = parseStatementMonth(receipt.month);
	if (!period) {
		throw new Error(`Receipt ${receipt.id} has an invalid month`);
	}
	return {
		id: receipt.id,
		number: receiptNumber(receipt.sequence, receipt.issuedAt),
		month: receipt.month,
		periodStart: period.periodStart.toISOString(),
		periodEnd: period.periodEnd.toISOString(),
		issuedAt: receipt.issuedAt.toISOString(),
		totalMicroUsd: receipt.content.totalMicroUsd,
	};
}

export function receiptDto(receipt: BillingReceipt): BillingReceiptDto {
	return {
		...receiptSummary(receipt),
		...receipt.content,
		billTo: receipt.billTo,
	};
}

export function receiptOtherAdjustments(receipt: BillingReceiptDto): MicroUsd {
	return MicroUsd.parse(receipt.closingEscrowMicroUsd)
		.subtract(MicroUsd.parse(receipt.openingEscrowMicroUsd))
		.subtract(MicroUsd.parse(receipt.depositsMicroUsd))
		.add(MicroUsd.parse(receipt.withdrawalsMicroUsd))
		.add(MicroUsd.parse(receipt.paidMicroUsd));
}

export function receiptUsd(microUsd: string): string {
	const amount = MicroUsd.parse(microUsd).toBigInt();
	const magnitude = amount < 0n ? -amount : amount;
	const cents = (magnitude + HALF_CENT_MICRO_USD) / MICRO_USD_PER_CENT;
	const fraction = (cents % CENTS_PER_USD)
		.toString()
		.padStart(RECEIPT_USD_DECIMALS, SEQUENCE_PAD);
	const whole = (cents / CENTS_PER_USD).toLocaleString(GROUPING_LOCALE);
	const sign = amount < 0n && cents > 0n ? NEGATIVE_SIGN : '';
	return `${sign}${whole}${DECIMAL_POINT}${fraction}`;
}

export function receiptResourceLabel({
	kind,
	id,
	name,
	project,
}: BillingResourceDto): string {
	const resource = [RECEIPT_RESOURCE_LABEL[kind], name ?? id]
		.filter(Boolean)
		.join(' ');
	return project ? `${project.name} / ${resource}` : resource;
}

export function receiptChargeRows(
	receipt: BillingReceiptDto
): { label: string; microUsd: string }[] {
	return [
		{ label: RECEIPT_CHARGE_LABEL.COMPUTE, microUsd: receipt.computeMicroUsd },
		{ label: RECEIPT_CHARGE_LABEL.DISKS, microUsd: receipt.disksMicroUsd },
		{ label: RECEIPT_CHARGE_LABEL.STORAGE, microUsd: receipt.storageMicroUsd },
		{
			label: RECEIPT_CHARGE_LABEL.REFUNDS,
			microUsd: MicroUsd.parse(receipt.refundsMicroUsd).negate().toString(),
		},
		...(receipt.consumptionTaxes.length > 0
			? [
					{ label: RECEIPT_CHARGE_LABEL.NET, microUsd: receipt.netMicroUsd },
					...receipt.consumptionTaxes.map((tax) => ({
						label: receiptTaxLabel(tax),
						microUsd: tax.taxMicroUsd,
					})),
				]
			: []),
	];
}

function csvRow(
	receipt: BillingReceiptDto,
	section: string,
	description: string,
	reference: string,
	microUsd: string
): CsvRow {
	return {
		[RECEIPT_CSV_COLUMN.RECEIPT]: receipt.number,
		[RECEIPT_CSV_COLUMN.SECTION]: section,
		[RECEIPT_CSV_COLUMN.DESCRIPTION]: description,
		[RECEIPT_CSV_COLUMN.REFERENCE]: reference,
		[RECEIPT_CSV_COLUMN.AMOUNT]: MicroUsd.parse(microUsd).toUsd(),
	};
}

export function receiptCsvRows(receipt: BillingReceiptDto): CsvRow[] {
	const row = (
		section: string,
		description: string,
		reference: string,
		microUsd: string
	) => csvRow(receipt, section, description, reference, microUsd);
	return [
		...receiptChargeRows(receipt).map(({ label, microUsd }) =>
			row(RECEIPT_SECTION.CHARGE, label, '', microUsd)
		),
		row(
			RECEIPT_SECTION.TOTAL,
			RECEIPT_CHARGE_LABEL.TOTAL,
			'',
			receipt.totalMicroUsd
		),
		row(
			RECEIPT_SECTION.BALANCE,
			RECEIPT_BALANCE_LABEL.OPENING,
			'',
			receipt.openingEscrowMicroUsd
		),
		row(
			RECEIPT_SECTION.BALANCE,
			RECEIPT_BALANCE_LABEL.CLOSING,
			'',
			receipt.closingEscrowMicroUsd
		),
		...receipt.payments.map((payment) =>
			row(
				RECEIPT_SECTION.PAYMENT,
				`${RECEIPT_PAYMENT_LABEL[payment.kind]} ${payment.occurredAt}`,
				payment.transactionHash ?? '',
				payment.amountMicroUsd
			)
		),
		...receipt.usageByResource.map((usage) =>
			row(
				RECEIPT_SECTION.USAGE,
				receiptResourceLabel(usage),
				usage.id ?? '',
				usage.amountMicroUsd
			)
		),
	];
}
