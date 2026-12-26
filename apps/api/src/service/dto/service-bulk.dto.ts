/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { uniqueItems } from '@snapflow/schemas/common/refinements/unique-items.refinement';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { SERVICE_BULK_LIMITS } from '@snapflow/schemas/service/constants/service-bulk.constants';
import * as z from 'zod';

export const bulkServiceActionSchema = contract(
	'BulkServiceAction',
	z.strictObject({
		serviceIds: z
			.array(z.uuid())
			.nonempty()
			.max(SERVICE_BULK_LIMITS.MAXIMUM_SERVICES)
			.check(uniqueItems)
			.meta({ description: 'Services of the environment to act on' }),
	})
);

export type BulkServiceActionDto = z.output<typeof bulkServiceActionSchema>;

export const serviceActionErrorSchema = contract(
	'ServiceActionError',
	z.object({
		code: z.string().meta({ example: 'service_not_deployed' }),
		message: z.string(),
	})
);

export const serviceActionResultSchema = contract(
	'ServiceActionResult',
	z.object({
		serviceId: z.string(),
		error: serviceActionErrorSchema.nullable().meta({
			description:
				'Why the action failed for this service; null when it succeeded',
		}),
	})
);

export type ServiceActionResultDto = z.input<typeof serviceActionResultSchema>;

export const bulkServiceActionResultSchema = contract(
	'BulkServiceActionResult',
	z.object({
		results: z.array(serviceActionResultSchema).meta({
			description: 'Outcome of each service, in the requested order',
		}),
	})
);

export type BulkServiceActionResultDto = z.input<
	typeof bulkServiceActionResultSchema
>;
