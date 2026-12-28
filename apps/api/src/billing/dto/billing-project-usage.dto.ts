/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { databaseEngineSchema } from '@snapflow/schemas/database/enums/database-engine.enum';
import { serviceKindSchema } from '@snapflow/schemas/service/enums/service-kind.enum';
import * as z from 'zod';
import { serviceWindowShape } from './billing-line-item.dto';

const totalMicroUsd = z.string().meta({
	description: 'Effective cost in millionths of a US dollar',
	example: '1250000',
});

export const billingServiceUsageSchema = contract(
	'BillingServiceUsage',
	z.object({
		service: z
			.object({
				id: z.string(),
				name: z.string(),
				kind: serviceKindSchema,
				icon: z.string().nullable(),
				databaseEngine: databaseEngineSchema.nullable(),
			})
			.nullable()
			.meta({ description: 'Null for services that were deleted' }),
		totalMicroUsd,
	})
);

export const billingEnvironmentSandboxUsageSchema = contract(
	'BillingEnvironmentSandboxUsage',
	z.object({
		sandbox: z
			.object({ id: z.string(), name: z.string() })
			.nullable()
			.meta({ description: 'Null for sandboxes that were deleted' }),
		totalMicroUsd,
	})
);

export const billingEnvironmentUsageSchema = contract(
	'BillingEnvironmentUsage',
	z.object({
		environment: z
			.object({ id: z.string(), name: z.string() })
			.nullable()
			.meta({ description: 'Null for environments that were deleted' }),
		totalMicroUsd,
		services: z.array(billingServiceUsageSchema),
		sandboxes: z.array(billingEnvironmentSandboxUsageSchema),
	})
);

export const billingProjectUsageSchema = contract(
	'BillingProjectUsage',
	z.object({
		project: z
			.object({ id: z.string(), name: z.string() })
			.nullable()
			.meta({ description: 'Null for projects that were deleted' }),
		totalMicroUsd,
		environments: z.array(billingEnvironmentUsageSchema),
	})
);

export const billingProjectUsageReportSchema = contract(
	'BillingProjectUsageReport',
	z.object({
		totalMicroUsd,
		sandboxesMicroUsd: totalMicroUsd.meta({
			description: 'Part of the total that sandboxes outside projects cost',
		}),
		otherMicroUsd: totalMicroUsd.meta({
			description:
				'Part of the total that neither projects nor sandboxes cost, such as building snapshots or volumes outside a service',
		}),
		projects: z.array(billingProjectUsageSchema).meta({
			description:
				'Cost per project, environment, service and sandbox, highest first; builds, previews and volumes count towards their service',
		}),
	})
);

export type BillingServiceUsageDto = z.input<typeof billingServiceUsageSchema>;
export type BillingEnvironmentSandboxUsageDto = z.input<
	typeof billingEnvironmentSandboxUsageSchema
>;
export type BillingEnvironmentUsageDto = z.input<
	typeof billingEnvironmentUsageSchema
>;
export type BillingProjectUsageDto = z.input<typeof billingProjectUsageSchema>;
export type BillingProjectUsageReportDto = z.input<
	typeof billingProjectUsageReportSchema
>;

export const billingProjectUsageQuerySchema =
	z.strictObject(serviceWindowShape);

export type BillingProjectUsageQueryDto = z.output<
	typeof billingProjectUsageQuerySchema
>;
