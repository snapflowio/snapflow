/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { USDC_UNIT } from '@snapflow/contracts/escrow';
import { DISPLAY_LOCALE, formatBasisPointsPercent } from './format.ts';

export const DECIMAL_BASE = 10n;
export const MICRO_USD_DECIMALS = 6;
export const MICRO_USD_PER_USD = USDC_UNIT;
const CENT_DECIMALS = 2;
const CENTS_PER_USD = DECIMAL_BASE ** BigInt(CENT_DECIMALS);
const MICRO_USD_PER_CENT = MICRO_USD_PER_USD / CENTS_PER_USD;
const HALF_CENT_MICRO_USD = MICRO_USD_PER_CENT / 2n;
const SUB_DOLLAR_RATE_DECIMALS = 4;

const GROUP_SEPARATOR = ',';
const GROUPED_WHOLE_PATTERN = /^\d{1,3}(?:,\d{3})+(?:\.\d*)?$/;
const TRAILING_ZEROS = /0+$/;
const WHOLE_FORMAT = new Intl.NumberFormat(DISPLAY_LOCALE, {
	maximumFractionDigits: 0,
});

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

function unsignedFraction(amount: bigint): string {
	return (amount % MICRO_USD_PER_USD)
		.toString()
		.padStart(MICRO_USD_DECIMALS, '0')
		.replace(TRAILING_ZEROS, '')
		.padEnd(CENT_DECIMALS, '0');
}

function formatUnsignedMicroUsd(amount: bigint, grouped: boolean): string {
	const whole = amount / MICRO_USD_PER_USD;
	const wholeText = grouped ? WHOLE_FORMAT.format(whole) : whole.toString();
	return `${wholeText}.${unsignedFraction(amount)}`;
}

export function roundedToCents(amount: bigint): bigint {
	const magnitude = amount < 0n ? -amount : amount;
	const cents = (magnitude + HALF_CENT_MICRO_USD) / MICRO_USD_PER_CENT;
	const rounded = cents * MICRO_USD_PER_CENT;
	return amount < 0n ? -rounded : rounded;
}

export function microUsdParts(amount: bigint): MicroUsdParts {
	const negative = amount < 0n;
	const magnitude = negative ? -amount : amount;
	return {
		negative,
		whole: WHOLE_FORMAT.format(magnitude / MICRO_USD_PER_USD),
		fraction: unsignedFraction(magnitude),
	};
}

export function isSubCent(amount: bigint): boolean {
	return amount % MICRO_USD_PER_CENT !== 0n;
}

export function formatMicroUsdAmount(value: string): string {
	const amount = BigInt(value);
	const sign = amount < 0n ? '-' : '';
	return `${sign}${formatUnsignedMicroUsd(amount < 0n ? -amount : amount, false)}`;
}

export function formatMicroUsd(value: string): string {
	const amount = BigInt(value);
	const sign = amount < 0n ? '-' : '';
	return `${sign}$${formatUnsignedMicroUsd(amount < 0n ? -amount : amount, true)}`;
}

export function formatUsd(value: string): string {
	const amount = BigInt(value);
	const magnitude = amount < 0n ? -amount : amount;
	if (magnitude < MICRO_USD_PER_CENT) return formatMicroUsd(value);
	return formatMicroUsd(roundedToCents(amount).toString());
}

function roundedMicroUsd(amount: bigint, decimals: number): bigint {
	const step = DECIMAL_BASE ** BigInt(MICRO_USD_DECIMALS - decimals);
	const magnitude = amount < 0n ? -amount : amount;
	const rounded = ((magnitude + step / 2n) / step) * step;
	return amount < 0n ? -rounded : rounded;
}

export function formatRate(microUsd: string): string {
	const amount = BigInt(microUsd);
	const magnitude = amount < 0n ? -amount : amount;
	const decimals =
		magnitude < MICRO_USD_PER_USD ? SUB_DOLLAR_RATE_DECIMALS : CENT_DECIMALS;
	const rounded = roundedMicroUsd(amount, decimals);
	return formatMicroUsd((rounded === 0n ? amount : rounded).toString());
}

export function formatHourlyPrice(microUsd: string): string {
	return `${formatRate(microUsd)}/h`;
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
