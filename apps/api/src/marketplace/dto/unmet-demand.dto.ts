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
import { integer } from '../../common/dto/fields/number.field';
import { continentSchema } from '../../location/enums/continent.enum';

export const unmetDemandSchema = contract(
	'UnmetDemand',
	z.object({
		priceClass: z.string().meta({
			description:
				'Price class the requests asked for: general, high_memory or gpu_<type>',
		}),
		continent: continentSchema.nullable().meta({
			description: 'Continent the requests were limited to; null when any',
		}),
		requests: integer(
			'Sandbox requests no machine could take in the last 7 days'
		),
		vcpus: z
			.number()
			.meta({ description: 'vCPUs those requests asked for in total' }),
		gpus: integer('GPUs those requests asked for in total'),
	})
);

export type UnmetDemandDto = z.input<typeof unmetDemandSchema>;
