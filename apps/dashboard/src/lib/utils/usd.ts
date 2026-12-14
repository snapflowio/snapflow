/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { USDC_UNIT } from '@snapflow/contracts/escrow';
import { formatUnits, maxInt256 } from 'viem';
import { DISPLAY_LOCALE, formatBasisPointsPercent } from './format.ts';

export const DECIMAL_BASE = 10n;
export const MICRO_USD_DECIMALS = 6;
export const MICRO_USD_PER_USD = USDC_UNIT;
const CENT_DECIMALS = 2;
const CENTS_PER_USD = DECIMAL_BASE ** BigInt(CENT_DECIMALS);
const MICRO_USD_PER_CENT = MICRO_USD_PER_USD / CENTS_PER_USD;
const SUB_DOLLAR_RATE_DECIMALS = 4;

const GROUP_SEPARATOR = ',';
const GROUPED_WHOLE_PATTERN = /^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/;
const TRAILING_ZEROS = /0+$/;

export function centsToMicroUsd(cents: number): string {
	return (BigInt(cents) * MICRO_USD_PER_CENT).toString();
}

export interface MicroUsdParts {
	negative: boolean;
	whole: string;
	fraction: string;
}

function usdInputPattern(decimals: number): RegExp {
	return new RegExp(String.raw`^(\d*)(?:\.(\d{0,${decimals}}))?$`);
}

export function parseUsdcInput(
	text: string,
	decimals = MICRO_USD_DECIMALS
): bigint | null {
	const trimmed = text.trim();
	const ungrouped = GROUPED_WHOLE_PATTERN.test(trimmed)
		? trimmed.replaceAll(GROUP_SEPARATOR, '')
		: trimmed;
	const match = usdInputPattern(decimals).exec(ungrouped);
	const whole = match?.[1] ?? '';
	const fraction = match?.[2] ?? '';
	if (whole === '' && fraction === '') return null;
	return (
		BigInt(whole || '0') * DECIMAL_BASE ** BigInt(decimals) +
		BigInt(fraction.padEnd(decimals, '0'))
	);
}

export function formatUsdcInput(
	value: bigint,
	decimals = MICRO_USD_DECIMALS
): string {
	const scale = DECIMAL_BASE ** BigInt(decimals);
	const whole = value / scale;
	const fraction = (value % scale).toString().padStart(decimals, '0');
	const trimmed = fraction.replace(TRAILING_ZEROS, '');
	const shown =
		trimmed.length > CENT_DECIMALS
			? trimmed
			: fraction.slice(0, Math.min(CENT_DECIMALS, decimals));
	return shown.length > 0 ? `${whole}.${shown}` : whole.toString();
}

export function usdInputToMicroUsd(value: string): string | null {
	return usdcInputUnits(value)?.toString() ?? null;
}

const CURRENCY_FORMAT = {
	style: 'currency',
	currency: 'USD',
	minimumFractionDigits: CENT_DECIMALS,
	roundingMode: 'halfExpand',
	signDisplay: 'negative',
} as const satisfies Intl.NumberFormatOptions;
const MICRO_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	...CURRENCY_FORMAT,
	maximumFractionDigits: MICRO_USD_DECIMALS,
});
const CENT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	...CURRENCY_FORMAT,
	maximumFractionDigits: CENT_DECIMALS,
});
const RATE_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	...CURRENCY_FORMAT,
	maximumFractionDigits: SUB_DOLLAR_RATE_DECIMALS,
});
const AMOUNT_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	minimumFractionDigits: CENT_DECIMALS,
	maximumFractionDigits: MICRO_USD_DECIMALS,
	useGrouping: false,
});
const ZERO_DIGITS = /^0+$/;

function usdText(amount: bigint): Intl.StringNumericLiteral {
	return formatUnits(amount, MICRO_USD_DECIMALS) as Intl.StringNumericLiteral;
}

function roundsToZero(format: Intl.NumberFormat, amount: bigint): boolean {
	return format
		.formatToParts(usdText(amount))
		.every(
			(part) =>
				(part.type !== 'integer' && part.type !== 'fraction') ||
				ZERO_DIGITS.test(part.value)
		);
}

export function microUsdParts(amount: bigint, precise: boolean): MicroUsdParts {
	const parts = (precise ? MICRO_FORMAT : CENT_FORMAT).formatToParts(
		usdText(amount)
	);
	return {
		negative: parts.some((part) => part.type === 'minusSign'),
		whole: parts
			.filter((part) => part.type === 'integer' || part.type === 'group')
			.map((part) => part.value)
			.join(''),
		fraction: parts.find((part) => part.type === 'fraction')?.value ?? '',
	};
}

export function isSubCent(amount: bigint): boolean {
	return amount % MICRO_USD_PER_CENT !== 0n;
}

export function formatMicroUsdAmount(value: string): string {
	return AMOUNT_FORMAT.format(usdText(BigInt(value)));
}

export function formatMicroUsd(value: string): string {
	return MICRO_FORMAT.format(usdText(BigInt(value)));
}

export function formatUsd(value: string): string {
	const amount = BigInt(value);
	const magnitude = amount < 0n ? -amount : amount;
	return (magnitude < MICRO_USD_PER_CENT ? MICRO_FORMAT : CENT_FORMAT).format(
		usdText(amount)
	);
}

export function formatRate(microUsd: string): string {
	const amount = BigInt(microUsd);
	const magnitude = amount < 0n ? -amount : amount;
	const format = magnitude < MICRO_USD_PER_USD ? RATE_FORMAT : CENT_FORMAT;
	return (roundsToZero(format, amount) ? MICRO_FORMAT : format).format(
		usdText(amount)
	);
}

export function formatHourlyPrice(microUsd: string): string {
	return `${formatRate(microUsd)}/h`;
}

export const UNLIMITED_AMOUNT_LABEL = 'Unlimited';

export function isUnlimitedAmount(amount: bigint): boolean {
	return amount > maxInt256;
}

export function formatUsdcLimit(amount: bigint): string {
	return isUnlimitedAmount(amount)
		? UNLIMITED_AMOUNT_LABEL
		: formatUsd(amount.toString());
}

export function formatHourlyLimit(amount: bigint): string {
	return isUnlimitedAmount(amount)
		? UNLIMITED_AMOUNT_LABEL
		: formatHourlyPrice(amount.toString());
}

export function platformFeeLabel(markupBasisPoints: number): string {
	return `Includes ${formatBasisPointsPercent(markupBasisPoints)} platform fee`;
}

const INVALID_USDC_AMOUNT_MESSAGE = 'Enter a USDC amount, like 50 or 12.50.';

export function usdcInputUnits(value: string): bigint | null {
	const units = parseUsdcInput(value);
	return units !== null && units > 0n ? units : null;
}

export function usdcAmountError(
	value: string,
	maximum: bigint | undefined,
	aboveMaximumMessage: string
): string | null {
	if (value.trim() === '') return null;
	const units = usdcInputUnits(value);
	if (units === null) return INVALID_USDC_AMOUNT_MESSAGE;
	return maximum !== undefined && units > maximum ? aboveMaximumMessage : null;
}

export function hasMicroUsd(value: string | null | undefined): boolean {
	return value !== null && value !== undefined && BigInt(value) > 0n;
}
