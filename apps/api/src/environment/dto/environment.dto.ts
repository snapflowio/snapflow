/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAXIMUM_SEARCH_QUERY_LENGTH } from '@snapflow/schemas/common/constants/query-limits.constants';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { deployTargetSchema } from '@snapflow/schemas/environment/enums/deploy-target.enum';
import { envFileField } from '@snapflow/schemas/service/fields/env-file.field';
import * as z from 'zod';
import { redactableEnv } from '../../common/dto/fields/env.field';
import { expectedTextField } from '../../common/dto/fields/expected-text.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { Environment } from '../entities/environment.entity';
import type { ResourceCounts } from '../queries/environment-service.query';
import {
	placementPreferencesInputSchema,
	placementPreferencesSchema,
} from './fields/placement-preferences.field';

const environmentName = z.string().nonempty().meta({
	description: 'Environment name, unique in the project',
	example: 'staging',
});

const environmentDescription = z.string().meta({
	description: 'Environment description',
});

const environmentEnv = envFileField.meta({
	description:
		'Environment variables in dotenv format; service variables reference them as environment.KEY',
	example: 'API_URL=https://api.example.com',
});

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

export const createEnvironmentSchema = contract(
	'CreateEnvironment',
	z.strictObject({
		projectId: z.uuid().meta({ description: 'Project of the environment' }),
		name: environmentName,
		description: environmentDescription.optional(),
	})
);

export type CreateEnvironmentDto = z.output<typeof createEnvironmentSchema>;

export const updateEnvironmentSchema = contract(
	'UpdateEnvironment',
	z.strictObject({
		name: environmentName.optional(),
		description: environmentDescription.optional(),
		env: environmentEnv.optional(),
		expectedEnv: expectedTextField,
		deployTarget: deployTargetSchema.optional(),
		machineId: z.uuid().nullable().optional().meta({
			description:
				'Machine services deploy to when the deploy target is machine',
		}),
		placement: placementPreferencesInputSchema.optional(),
	})
);

export type UpdateEnvironmentDto = z.output<typeof updateEnvironmentSchema>;

export const duplicateEnvironmentSchema = contract(
	'DuplicateEnvironment',
	z.strictObject({
		name: environmentName,
		description: environmentDescription.optional(),
	})
);

export type DuplicateEnvironmentDto = z.output<
	typeof duplicateEnvironmentSchema
>;

export const listEnvironmentsQuerySchema = z.strictObject({
	projectId: z.uuid().meta({ description: 'Project to list environments of' }),
	q: z
		.string()
		.max(MAXIMUM_SEARCH_QUERY_LENGTH)
		.optional()
		.meta({ description: 'Partial match on name or description' }),
});

export type ListEnvironmentsQueryDto = z.output<
	typeof listEnvironmentsQuerySchema
>;

const environmentSummaryShape = {
	id: z.string().meta({ description: 'Environment ID' }),
	projectId: z.string().meta({ description: 'Project ID' }),
	name: environmentName,
	description: z.string().nullable(),
	isDefault: z.boolean().meta({
		description:
			'The production environment created with the project; it cannot be renamed or deleted',
	}),
	deployTarget: deployTargetSchema,
	machineId: z.string().nullable().meta({
		description:
			'Machine the environment runs on: the chosen machine, or the machine that automatic placement uses now',
	}),
	createdAt: timestamp,
	updatedAt: timestamp,
};

const resourceCountsShape = {
	serviceCount: z.int().nonnegative().meta({
		description: 'Number of services in the environment',
	}),
	sandboxCount: z.int().nonnegative().meta({
		description: 'Number of sandboxes in the environment',
	}),
};

export const environmentSummarySchema = contract(
	'EnvironmentSummary',
	z.object({ ...environmentSummaryShape, ...resourceCountsShape })
);

export type EnvironmentSummaryDto = z.input<typeof environmentSummarySchema>;

export const environmentSchema = contract(
	'Environment',
	z.object({
		...environmentSummaryShape,
		env: redactableEnv(environmentEnv),
		placement: placementPreferencesSchema,
	})
);

export type EnvironmentDto = z.input<typeof environmentSchema>;

function environmentFields(environment: Environment) {
	return {
		id: environment.id,
		projectId: environment.projectId,
		name: environment.name,
		description: environment.description,
		isDefault: environment.isDefault,
		deployTarget: environment.deployTarget,
		createdAt: environment.createdAt.toISOString(),
		updatedAt: environment.updatedAt.toISOString(),
	};
}

type EnvironmentMachine = Pick<EnvironmentDto, 'machineId'>;

export function toEnvironmentSummaryDto(
	environment: Environment,
	details: ResourceCounts & EnvironmentMachine
): EnvironmentSummaryDto {
	return {
		...environmentFields(environment),
		...details,
	};
}

export function toEnvironmentDto(
	environment: Environment,
	details: Pick<EnvironmentDto, 'env'> & EnvironmentMachine
): EnvironmentDto {
	return {
		...environmentFields(environment),
		...details,
		placement: environment.placement,
	};
}
