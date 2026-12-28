/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import type { Machine } from '../../machine/entities/machine.entity';
import { continentSchema } from '../enums/continent.enum';

type PubliclyLocatedRecord = Pick<Machine, 'country' | 'continent' | 'region'>;

type LocatedRecord = PubliclyLocatedRecord & Pick<Machine, 'city'>;

const publicLocationShape = {
	country: z.string().meta({
		description: 'ISO 3166-1 alpha-2 country code',
		example: 'DE',
	}),
	continent: continentSchema,
	region: z.string().nullable().meta({
		description:
			'State, province or comparable region the IP geolocation database places the address in',
		example: 'Hesse',
	}),
};

export const publicLocationSchema = contract(
	'PublicLocation',
	z.object(publicLocationShape).meta({
		description:
			'Coarse location shown to other organizations: country and region, never the city',
	})
);

export type PublicLocationDto = z.input<typeof publicLocationSchema>;

export const locationSchema = contract(
	'Location',
	z.object({
		...publicLocationShape,
		city: z.string().nullable().meta({
			description: 'City the IP geolocation database places the address in',
			example: 'Frankfurt am Main',
		}),
	})
);

export type LocationDto = z.input<typeof locationSchema>;

export function toPublicLocationDto(
	record: PubliclyLocatedRecord
): PublicLocationDto | null {
	if (!record.country || !record.continent) return null;
	return {
		country: record.country,
		continent: record.continent,
		region: record.region,
	};
}

export function toLocationDto(record: LocatedRecord): LocationDto | null {
	const location = toPublicLocationDto(record);
	return location && { ...location, city: record.city };
}
