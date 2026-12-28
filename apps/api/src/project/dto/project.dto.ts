/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MAXIMUM_SEARCH_QUERY_LENGTH } from '@snapflow/schemas/common/constants/query-limits.constants';
import { cursorPageQueryShape } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { projectNameField } from '@snapflow/schemas/project/schemas/project-fields.schema';
import { envFileField } from '@snapflow/schemas/service/fields/env-file.field';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { redactableEnv } from '../../common/dto/fields/env.field';
import { expectedTextField } from '../../common/dto/fields/expected-text.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import {
	type EnvironmentSummaryDto,
	environmentSummarySchema,
} from '../../environment/dto/environment.dto';
import type { ResourceCounts } from '../../environment/queries/environment-service.query';
import { type TagDto, tagSchema } from '../../tag/dto/tag.dto';
import { workloadOwnerKindSchema } from '../../workload/enums/workload-owner-kind.enum';
import type { Project } from '../entities/project.entity';
import type { PlacementViolationRow } from '../queries/project-placement-violation.query';
import {
	placementPolicyInputSchema,
	placementPolicySchema,
} from './fields/placement-policy.field';

const projectEnv = envFileField.meta({
	description:
		'Project variables in dotenv format; service variables reference them as project.KEY',
	example: 'SENTRY_DSN=https://key@sentry.example.com/1',
});

const projectTagIds = z.array(z.uuid()).meta({
	description: 'Every tag of the project; replaces the current tags',
});

const searchTerm = z.string().max(MAXIMUM_SEARCH_QUERY_LENGTH).optional();

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

export const createProjectSchema = contract(
	'CreateProject',
	z.strictObject({
		name: projectNameField,
		description: z.string().optional(),
		env: projectEnv.optional(),
		tagIds: projectTagIds.optional(),
		placementPolicy: placementPolicyInputSchema.optional(),
	})
);

export type CreateProjectDto = z.output<typeof createProjectSchema>;

export const updateProjectSchema = contract(
	'UpdateProject',
	z.strictObject({
		name: projectNameField.optional(),
		description: z.string().nullable().optional(),
		env: projectEnv.optional(),
		expectedEnv: expectedTextField,
		tagIds: projectTagIds.optional(),
		placementPolicy: placementPolicyInputSchema.optional().meta({
			description:
				'Hard placement rule for every workload of the project; running workloads outside a new rule are flagged, not moved',
		}),
	})
);

export type UpdateProjectDto = z.output<typeof updateProjectSchema>;

export const replaceProjectTagsSchema = contract(
	'ReplaceProjectTags',
	z.strictObject({
		tagIds: projectTagIds,
	})
);

export type ReplaceProjectTagsDto = z.output<typeof replaceProjectTagsSchema>;

export const duplicateProjectSchema = contract(
	'DuplicateProject',
	z
		.strictObject({
			sourceEnvironmentId: z.uuid().meta({
				description: 'Environment of this project whose services are copied',
			}),
			name: z.string().meta({
				description:
					'Name of the new project; ignored when copying into an environment',
			}),
			description: z.string().optional(),
			includeServices: z.boolean().default(true),
			selectedServices: z
				.array(z.strictObject({ id: z.uuid() }))
				.optional()
				.meta({
					description:
						'Services to copy; leave out to copy every service you can access',
				}),
			targetEnvironmentId: z.uuid().nullable().default(null).meta({
				description:
					'Environment of any project to copy the services into; a service whose name is taken there becomes "<name> (copy)". Null creates a new project',
			}),
		})
		.superRefine(({ targetEnvironmentId, name }, context) => {
			if (targetEnvironmentId !== null) return;
			for (const { message } of projectNameField.safeParse(name).error
				?.issues ?? []) {
				context.addIssue({ code: 'custom', path: ['name'], message });
			}
		})
);

export type DuplicateProjectDto = z.output<typeof duplicateProjectSchema>;

export const listProjectsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	q: searchTerm.meta({ description: 'Partial match on name or description' }),
	name: searchTerm.meta({ description: 'Partial match on name' }),
	description: searchTerm.meta({ description: 'Partial match on description' }),
});

export type ListProjectsQueryDto = z.output<typeof listProjectsQuerySchema>;

const projectSummaryShape = {
	id: z.string().meta({ description: 'Project ID' }),
	organizationId: z.string(),
	name: z.string().meta({ example: 'Storefront' }),
	description: z.string().nullable(),
	tags: z.array(tagSchema),
	serviceCount: z.int().nonnegative().meta({
		description: 'Number of services across the project environments',
	}),
	sandboxCount: z.int().nonnegative().meta({
		description: 'Number of sandboxes across the project environments',
	}),
	environmentCount: z.int().nonnegative().meta({
		description: 'Number of environments in the project',
	}),
	createdAt: timestamp,
	updatedAt: timestamp,
};

export const projectSummarySchema = contract(
	'ProjectSummary',
	z.object(projectSummaryShape)
);

export type ProjectSummaryDto = z.input<typeof projectSummarySchema>;

const placementViolationSchema = contract(
	'ProjectPlacementViolation',
	z.object({
		workloadId: z.string(),
		name: z.string(),
		ownerKind: workloadOwnerKindSchema,
		ownerId: z.string(),
		machineId: z.uuid(),
		country: z.string().nullable().meta({
			description: 'Country of the machine the workload runs on',
		}),
	})
);

export const projectSchema = contract(
	'Project',
	z.object({
		...projectSummaryShape,
		env: redactableEnv(projectEnv),
		environments: z.array(environmentSummarySchema).meta({
			description: 'Environments of the project, oldest first',
		}),
		placementPolicy: placementPolicySchema,
		placementViolations: z.array(placementViolationSchema).meta({
			description:
				'Running workloads of the project on machines outside its placement policy; moving them is up to you',
		}),
	})
);

export type ProjectDto = z.input<typeof projectSchema>;

export const projectPageSchema = cursorPage(
	'ProjectPage',
	projectSummarySchema
);

export type ProjectPageDto = z.input<typeof projectPageSchema>;

export function toProjectSummaryDto(
	project: Project,
	details: ResourceCounts & {
		tags: readonly TagDto[];
		environmentCount: number;
	}
): ProjectSummaryDto {
	return {
		id: project.id,
		organizationId: project.organizationId,
		name: project.name,
		description: project.description,
		tags: [...details.tags],
		serviceCount: details.serviceCount,
		sandboxCount: details.sandboxCount,
		environmentCount: details.environmentCount,
		createdAt: project.createdAt.toISOString(),
		updatedAt: project.updatedAt.toISOString(),
	};
}

export function toProjectDto(
	project: Project,
	details: ResourceCounts & {
		tags: readonly TagDto[];
		env: string | null;
		environments: readonly EnvironmentSummaryDto[];
		placementViolations: readonly PlacementViolationRow[];
	}
): ProjectDto {
	return {
		...toProjectSummaryDto(project, {
			tags: details.tags,
			serviceCount: details.serviceCount,
			sandboxCount: details.sandboxCount,
			environmentCount: details.environments.length,
		}),
		env: details.env,
		environments: [...details.environments],
		placementPolicy: project.placementPolicy,
		placementViolations: details.placementViolations.map(
			({ workloadId, name, ownerKind, ownerId, machineId, country }) => ({
				workloadId,
				name,
				ownerKind,
				ownerId,
				machineId,
				country,
			})
		),
	};
}
