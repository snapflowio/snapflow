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

export const CustomerType = {
	CONSUMER: 'consumer',
	BUSINESS: 'business',
} as const;

export type CustomerType = (typeof CustomerType)[keyof typeof CustomerType];

export const EU_MEMBER_STATES: ReadonlySet<string> = new Set([
	'AT',
	'BE',
	'BG',
	'CY',
	'CZ',
	'DE',
	'DK',
	'EE',
	'ES',
	'FI',
	'FR',
	'GR',
	'HR',
	'HU',
	'IE',
	'IT',
	'LT',
	'LU',
	'LV',
	'MT',
	'NL',
	'PL',
	'PT',
	'RO',
	'SE',
	'SI',
	'SK',
]);

const OTHER_CONSUMER_PROTECTION_COUNTRIES = ['IS', 'LI', 'NO', 'GB', 'CH'];

export const CONSUMER_PROTECTION_COUNTRIES: ReadonlySet<string> = new Set([
	...EU_MEMBER_STATES,
	...OTHER_CONSUMER_PROTECTION_COUNTRIES,
]);

export const WITHDRAWAL_PERIOD_DAYS = 14;

export function hasConsumerProtection(
	customerType: CustomerType,
	country: string
): boolean {
	return (
		customerType === CustomerType.CONSUMER &&
		CONSUMER_PROTECTION_COUNTRIES.has(country)
	);
}
