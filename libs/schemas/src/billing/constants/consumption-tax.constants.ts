/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export const TAX_RATE_BASIS_POINTS_SCALE = 10_000;

export interface ConsumptionTaxRate {
	readonly country: string;
	readonly rateBasisPoints: number;
	readonly effectiveFrom: string;
}

export const CONSUMPTION_TAX_RATES: readonly ConsumptionTaxRate[] = [
	{ country: 'AT', rateBasisPoints: 2000, effectiveFrom: '2016-01-01' },
	{ country: 'BE', rateBasisPoints: 2100, effectiveFrom: '1996-01-01' },
	{ country: 'BG', rateBasisPoints: 2000, effectiveFrom: '1999-01-01' },
	{ country: 'CY', rateBasisPoints: 1900, effectiveFrom: '2014-01-13' },
	{ country: 'CZ', rateBasisPoints: 2100, effectiveFrom: '2013-01-01' },
	{ country: 'DE', rateBasisPoints: 1900, effectiveFrom: '2021-01-01' },
	{ country: 'DK', rateBasisPoints: 2500, effectiveFrom: '1992-01-01' },
	{ country: 'EE', rateBasisPoints: 2200, effectiveFrom: '2024-01-01' },
	{ country: 'EE', rateBasisPoints: 2400, effectiveFrom: '2025-07-01' },
	{ country: 'ES', rateBasisPoints: 2100, effectiveFrom: '2012-09-01' },
	{ country: 'FI', rateBasisPoints: 2400, effectiveFrom: '2013-01-01' },
	{ country: 'FI', rateBasisPoints: 2550, effectiveFrom: '2024-09-01' },
	{ country: 'FR', rateBasisPoints: 2000, effectiveFrom: '2014-01-01' },
	{ country: 'GR', rateBasisPoints: 2400, effectiveFrom: '2016-06-01' },
	{ country: 'HR', rateBasisPoints: 2500, effectiveFrom: '2012-03-01' },
	{ country: 'HU', rateBasisPoints: 2700, effectiveFrom: '2012-01-01' },
	{ country: 'IE', rateBasisPoints: 2300, effectiveFrom: '2021-03-01' },
	{ country: 'IT', rateBasisPoints: 2200, effectiveFrom: '2013-10-01' },
	{ country: 'LT', rateBasisPoints: 2100, effectiveFrom: '2009-09-01' },
	{ country: 'LU', rateBasisPoints: 1700, effectiveFrom: '2024-01-01' },
	{ country: 'LV', rateBasisPoints: 2100, effectiveFrom: '2011-07-01' },
	{ country: 'MT', rateBasisPoints: 1800, effectiveFrom: '2004-01-01' },
	{ country: 'NL', rateBasisPoints: 2100, effectiveFrom: '2012-10-01' },
	{ country: 'PL', rateBasisPoints: 2300, effectiveFrom: '2011-01-01' },
	{ country: 'PT', rateBasisPoints: 2300, effectiveFrom: '2011-01-01' },
	{ country: 'RO', rateBasisPoints: 1900, effectiveFrom: '2017-01-01' },
	{ country: 'RO', rateBasisPoints: 2100, effectiveFrom: '2025-08-01' },
	{ country: 'SE', rateBasisPoints: 2500, effectiveFrom: '1990-07-01' },
	{ country: 'SI', rateBasisPoints: 2200, effectiveFrom: '2013-07-01' },
	{ country: 'SK', rateBasisPoints: 2000, effectiveFrom: '2011-01-01' },
	{ country: 'SK', rateBasisPoints: 2300, effectiveFrom: '2025-01-01' },
	{ country: 'GB', rateBasisPoints: 2000, effectiveFrom: '2011-01-04' },
];

export interface ConsumptionTaxRegistrationThreshold {
	readonly country: string;
	readonly yearlyRevenueUsd: number;
}

export const CONSUMPTION_TAX_REGISTRATION_THRESHOLDS: readonly ConsumptionTaxRegistrationThreshold[] =
	[
		{ country: 'AU', yearlyRevenueUsd: 48_000 },
		{ country: 'CA', yearlyRevenueUsd: 21_000 },
		{ country: 'CH', yearlyRevenueUsd: 120_000 },
		{ country: 'IN', yearlyRevenueUsd: 0 },
		{ country: 'JP', yearlyRevenueUsd: 64_000 },
		{ country: 'KR', yearlyRevenueUsd: 0 },
		{ country: 'NO', yearlyRevenueUsd: 4_500 },
		{ country: 'NZ', yearlyRevenueUsd: 35_000 },
		{ country: 'SG', yearlyRevenueUsd: 74_000 },
		{ country: 'TR', yearlyRevenueUsd: 0 },
		{ country: 'ZA', yearlyRevenueUsd: 54_000 },
	];
