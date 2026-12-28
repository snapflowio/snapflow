/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SUBDIVISION_CODE_SEPARATOR } from '../constants/location.constants';
import type { GeoPlace, SanctionedRegions } from '../types/geo-location.types';

export function subdivisionCode(country: string, isoCode: string): string {
	return `${country}${SUBDIVISION_CODE_SEPARATOR}${isoCode}`;
}

export function sanctionedPlace(
	place: { country: string; subdivisions: readonly string[] },
	regions: SanctionedRegions
): GeoPlace | null {
	const { country, subdivisions } = place;
	if (regions.countries.has(country)) {
		return { country, subdivision: subdivisions[0] ?? null };
	}
	const subdivision = subdivisions.find((code) =>
		regions.subdivisions.has(code)
	);
	return subdivision ? { country, subdivision } : null;
}
