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
import { BillingResourceKind } from '../enums/billing-resource-kind.enum';

export const billingResourceSchema = contract(
	'BillingResource',
	z.object({
		kind: z.enum(BillingResourceKind).meta({
			description:
				'What was charged; other is work that belongs to none of them, such as building snapshots',
		}),
		id: z.string().nullable().meta({ description: 'Null for other usage' }),
		name: z
			.string()
			.nullable()
			.meta({ description: 'Null once the resource is deleted' }),
		project: z
			.object({ id: z.uuid(), name: z.string() })
			.nullable()
			.meta({ description: 'Project of the resource, if it has one' }),
	})
);

export type BillingResourceDto = z.input<typeof billingResourceSchema>;

export const billingResourceUsageSchema = contract(
	'BillingResourceUsage',
	billingResourceSchema.extend({ amountMicroUsd: z.string() })
);

export type BillingResourceUsageDto = z.input<
	typeof billingResourceUsageSchema
>;
