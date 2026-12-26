/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	PUBLIC_SANCTIONED_COUNTRIES,
	PUBLIC_SANCTIONED_SUBDIVISIONS,
} from 'astro:env/client';

const PLACE_NAME_LANGUAGE = 'en';
const CODE_LIST_SEPARATOR = ',';
const SUBDIVISION_CODE_SEPARATOR = '-';

const SUBDIVISION_NAMES: Readonly<Record<string, string>> = {
	'UA-09': 'Luhansk Oblast',
	'UA-14': 'Donetsk Oblast',
	'UA-23': 'Zaporizhzhia Oblast',
	'UA-40': 'Sevastopol',
	'UA-43': 'Autonomous Republic of Crimea',
	'UA-65': 'Kherson Oblast',
};

const COUNTRY_NAMES = new Intl.DisplayNames([PLACE_NAME_LANGUAGE], {
	type: 'region',
});

export interface SanctionedPlace {
	readonly code: string;
	readonly name: string;
}

function codes(list: string): string[] {
	return list
		.split(CODE_LIST_SEPARATOR)
		.map((code) => code.trim())
		.filter((code) => code.length > 0);
}

function countryName(code: string): string {
	return COUNTRY_NAMES.of(code) ?? code;
}

function subdivisionName(code: string): string {
	const [country] = code.split(SUBDIVISION_CODE_SEPARATOR);
	return `${SUBDIVISION_NAMES[code] ?? code}, ${countryName(country)}`;
}

export const SANCTIONED_COUNTRIES: readonly SanctionedPlace[] = codes(
	PUBLIC_SANCTIONED_COUNTRIES
).map((code) => ({ code, name: countryName(code) }));

export const SANCTIONED_SUBDIVISIONS: readonly SanctionedPlace[] = codes(
	PUBLIC_SANCTIONED_SUBDIVISIONS
).map((code) => ({ code, name: subdivisionName(code) }));
