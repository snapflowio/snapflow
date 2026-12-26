/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { countries } from 'countries-list';
import {
	countryDisplayName,
	isCountryCode,
} from '../../../location/utils/location-constraint.util';
import {
	ISO_ALPHA_2_PATTERN,
	SANCTIONS_COUNTRY_ALIASES,
} from '../../constants/sanctions.constants';
import { normalizedName } from './name-normalize.util';

const UNDETERMINED_LANGUAGE = 'und';

function countryNameIndex(): ReadonlyMap<string, string> {
	const index = new Map<string, string>();
	for (const [code, { name }] of Object.entries(countries)) {
		for (const spelled of [countryDisplayName(code), name]) {
			const key = spelled ? normalizedName(spelled) : '';
			if (key) index.set(key, code);
		}
	}
	for (const [alias, code] of Object.entries(SANCTIONS_COUNTRY_ALIASES)) {
		index.set(normalizedName(alias), code);
	}
	return index;
}

const COUNTRY_BY_NAME = countryNameIndex();

function currentCode(code: string): string | null {
	const current = new Intl.Locale(`${UNDETERMINED_LANGUAGE}-${code}`).region;
	return current && isCountryCode(current) ? current : null;
}

export function countryCode(value: string): string | null {
	const trimmed = value.trim();
	if (ISO_ALPHA_2_PATTERN.test(trimmed)) return currentCode(trimmed);
	return COUNTRY_BY_NAME.get(normalizedName(trimmed)) ?? null;
}

export function countryCodes(values: readonly string[]): string[] {
	return [
		...new Set(values.flatMap((value) => countryCode(value) ?? [])),
	].sort();
}
