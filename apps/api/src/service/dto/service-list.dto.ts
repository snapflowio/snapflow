/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAXIMUM_SEARCH_QUERY_LENGTH } from '@snapflow/schemas/common/constants/query-limits.constants';
import { queryArray } from '@snapflow/schemas/common/fields/query.field';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { databaseEngineSchema } from '@snapflow/schemas/database/enums/database-engine.enum';
import { serviceKindSchema } from '@snapflow/schemas/service/enums/service-kind.enum';
import { serviceRuntimeStateSchema } from '@snapflow/schemas/service/enums/service-runtime-state.enum';
import { serviceStatusSchema } from '@snapflow/schemas/service/enums/service-status.enum';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { type TagDto, tagSchema } from '../../tag/dto/tag.dto';
import type { Service } from '../entities/service.entity';
import type { ServiceListingDetails } from '../queries/service-listing.query';
import { serviceSchema, toServiceDto } from './service.dto';

export const serviceDomainSchema = contract(
	'ServiceDomain',
	z.object({
		host: z.string().meta({ example: 'app.example.com' }),
		path: z.string().meta({ example: '/' }),
		https: z.boolean(),
	})
);

export type ServiceDomainDto = z.input<typeof serviceDomainSchema>;

export const serviceListItemSchema = contract(
	'ServiceListItem',
	serviceSchema.extend({
		environmentName: z.string(),
		projectId: z.string(),
		projectName: z.string(),
		databaseEngine: databaseEngineSchema.nullable().meta({
			description: 'Engine of a database service; null for other kinds',
		}),
		effectiveMachineId: z.string().nullable().meta({
			description:
				"Machine the service deploys to: its own deploy target's, or the environment's; null until placement picks one",
		}),
		tags: z.array(tagSchema),
		domains: z.array(serviceDomainSchema).meta({
			description: 'Enabled domains of the service, oldest first',
		}),
		lastDeployedAt: z.iso.datetime().nullable().meta({
			description:
				'When the latest deployment finished, or started or was queued when it has not finished; null without deployments',
			example: TIMESTAMP_EXAMPLE,
		}),
	})
);

export type ServiceListItemDto = z.input<typeof serviceListItemSchema>;

export function toServiceListItemDto(
	service: Service,
	details: ServiceListingDetails,
	tags: TagDto[]
): ServiceListItemDto {
	return {
		...toServiceDto(service),
		...details,
		tags,
		lastDeployedAt: details.lastDeployedAt?.toISOString() ?? null,
	};
}

export const listServicesQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	environmentId: z
		.uuid()
		.optional()
		.meta({ description: 'Only services of this environment' }),
	q: z
		.string()
		.max(MAXIMUM_SEARCH_QUERY_LENGTH)
		.optional()
		.meta({ description: 'Partial match on name, app name or description' }),
	kinds: queryArray(serviceKindSchema).meta({
		description: 'Only services of these kinds',
	}),
	statuses: queryArray(serviceStatusSchema).meta({
		description:
			'Only services whose last deployment has one of these statuses',
	}),
	runtimeStates: queryArray(serviceRuntimeStateSchema).meta({
		description: 'Only services in one of these runtime states',
	}),
	machineIds: queryArray(z.uuid()).meta({
		description: 'Only services that deploy to one of these machines',
	}),
	tagIds: queryArray(z.uuid()).meta({
		description: 'Only services with at least one of these tags',
	}),
});

export type ListServicesQueryDto = z.output<typeof listServicesQuerySchema>;

export const servicePageSchema = cursorPage(
	'ServicePage',
	serviceListItemSchema
);

export type ServicePageDto = z.input<typeof servicePageSchema>;
