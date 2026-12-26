/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, type OnModuleInit } from '@nestjs/common';
import { type CityResponse, open, type Reader, validate } from 'maxmind';
import { unmappedIpAddress } from '../../common/utils/ip-address.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	CONTINENT_BY_GEOIP_CODE,
	LOCATION_NAME_LANGUAGE,
} from '../constants/location.constants';
import type {
	GeoLocation,
	GeoPlace,
	SanctionedRegions,
} from '../types/geo-location.types';
import {
	sanctionedPlace,
	subdivisionCode,
} from '../utils/sanctioned-place.util';

@Injectable()
export class GeoIpService implements OnModuleInit {
	private reader: Reader<CityResponse> | undefined;

	private readonly coordinateScale: number;

	private readonly sanctionedRegions: SanctionedRegions;

	constructor(private readonly config: TypedConfigService) {
		this.coordinateScale = 10 ** config.getOrThrow('geoIp.coordinateDecimals');
		this.sanctionedRegions = {
			countries: new Set(config.getOrThrow('sanctions.sanctionedCountries')),
			subdivisions: new Set(
				config.getOrThrow('sanctions.sanctionedSubdivisions')
			),
		};
	}

	async onModuleInit(): Promise<void> {
		this.reader = await open<CityResponse>(
			this.config.getOrThrow('geoIp.databasePath')
		);
	}

	inSanctionedRegion(address: string | undefined): boolean {
		return this.sanctionedPlace(address) !== null;
	}

	sanctionedPlace(address: string | undefined): GeoPlace | null {
		const record = this.record(address);
		const country = record?.country?.iso_code;
		if (!country) return null;
		return sanctionedPlace(
			{ country, subdivisions: subdivisionCodes(country, record) },
			this.sanctionedRegions
		);
	}

	sanctionsCountry(country: string): boolean {
		return this.sanctionedRegions.countries.has(country);
	}

	place(address: string | undefined): GeoPlace | null {
		const record = this.record(address);
		const country = record?.country?.iso_code;
		if (!country) return null;
		return {
			country,
			subdivision: subdivisionCodes(country, record)[0] ?? null,
		};
	}

	locate(address: string | undefined): GeoLocation | null {
		const record = this.record(address);
		const country = record?.country?.iso_code;
		const continent = record?.continent
			? CONTINENT_BY_GEOIP_CODE.get(record.continent.code)
			: undefined;
		if (!record?.location || !country || !continent) return null;
		return {
			country,
			continent,
			region: record.subdivisions?.[0]?.names[LOCATION_NAME_LANGUAGE] ?? null,
			city: record.city?.names[LOCATION_NAME_LANGUAGE] ?? null,
			latitude: this.coarsen(record.location.latitude),
			longitude: this.coarsen(record.location.longitude),
		};
	}

	private coarsen(coordinate: number): number {
		return Math.round(coordinate * this.coordinateScale) / this.coordinateScale;
	}

	private record(address: string | undefined): CityResponse | null {
		if (!this.reader) {
			throw new Error('The IP geolocation database is not loaded');
		}
		if (!address) return null;
		const normalized = unmappedIpAddress(address);
		if (!validate(normalized)) return null;
		return this.reader.get(normalized);
	}
}

function subdivisionCodes(country: string, record: CityResponse): string[] {
	return (record.subdivisions ?? []).map((subdivision) =>
		subdivisionCode(country, subdivision.iso_code)
	);
}
