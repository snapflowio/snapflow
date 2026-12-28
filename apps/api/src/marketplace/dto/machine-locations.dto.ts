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
import { publicLocationSchema } from '../../location/dto/location.dto';
import { continentSchema } from '../../location/enums/continent.enum';

const MACHINE_COUNT_DESCRIPTION = 'Listed machines the organization can use';

const countryMachinesSchema = contract(
	'CountryMachines',
	z.object({
		country: z.string().meta({
			description: 'ISO 3166-1 alpha-2 country code',
			example: 'DE',
		}),
		machineCount: z.int().meta({ description: MACHINE_COUNT_DESCRIPTION }),
	})
);

const continentMachinesSchema = contract(
	'ContinentMachines',
	z.object({
		continent: continentSchema,
		machineCount: z.int().meta({ description: MACHINE_COUNT_DESCRIPTION }),
		countries: z.array(countryMachinesSchema),
	})
);

export type ContinentMachinesDto = z.input<typeof continentMachinesSchema>;

export const machineLocationsSchema = contract(
	'MachineLocations',
	z.object({
		caller: publicLocationSchema.nullable().meta({
			description:
				'Where the caller is according to IP geolocation; automatic placement prefers machines near it',
		}),
		continents: z.array(continentMachinesSchema),
	})
);

export type MachineLocationsDto = z.input<typeof machineLocationsSchema>;
