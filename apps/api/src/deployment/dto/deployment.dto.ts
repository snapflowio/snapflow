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
import { deploymentKindSchema } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { deploymentOwnerKindSchema } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';
import { deploymentStatusSchema } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { deploymentTriggerSchema } from '@snapflow/schemas/deployment/enums/deployment-trigger.enum';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import {
	nullableTimestamp,
	TIMESTAMP_EXAMPLE,
} from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { serviceSummarySchema } from '../../service/dto/service-summary.dto';
import type { ServiceSummary } from '../../service/queries/service-summary.query';
import type { Deployment } from '../entities/deployment.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

export const deploymentSchema = contract(
	'Deployment',
	z.object({
		id: z.string().meta({ description: 'Deployment ID' }),
		organizationId: z.string(),
		kind: deploymentKindSchema,
		ownerKind: deploymentOwnerKindSchema,
		serviceId: z.string().nullable(),
		previewDeploymentId: z.string().nullable(),
		serviceBackupId: z.string().nullable(),
		volumeArchiveId: z.string().nullable(),
		scheduleId: z.string().nullable(),
		trigger: deploymentTriggerSchema.nullable().meta({
			description:
				'What started the deployment; null for backup, restore, volume archive and schedule runs',
		}),
		triggeredBy: z.string().nullable().meta({
			description:
				'Account that pushed, as the git provider or registry reports it, or the name of the API key; null for manual deployments',
		}),
		title: z.string().meta({ example: 'Deployment' }),
		description: z.string(),
		status: deploymentStatusSchema,
		machineId: z.string().nullable().meta({
			description: 'Machine the deployment runs on, once resolved',
		}),
		buildId: z.string().nullable(),
		rollbackId: z.string().nullable().meta({
			description:
				'Rollback this deployment restores, for rollback deployments',
		}),
		errorMessage: z.string().nullable(),
		startedAt: nullableTimestamp,
		finishedAt: nullableTimestamp,
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type DeploymentDto = z.input<typeof deploymentSchema>;

export function toDeploymentDto(deployment: Deployment): DeploymentDto {
	return {
		id: deployment.id,
		organizationId: deployment.organizationId,
		kind: deployment.kind,
		ownerKind: deployment.ownerKind,
		serviceId: deployment.serviceId,
		previewDeploymentId: deployment.previewDeploymentId,
		serviceBackupId: deployment.serviceBackupId,
		volumeArchiveId: deployment.volumeArchiveId,
		scheduleId: deployment.scheduleId,
		trigger: deployment.trigger,
		triggeredBy: deployment.triggeredBy,
		title: deployment.title,
		description: deployment.description,
		status: deployment.status,
		machineId: deployment.machineId,
		buildId: deployment.buildId,
		rollbackId: deployment.rollbackId,
		errorMessage: deployment.errorMessage,
		startedAt: toIsoStringOrNull(deployment.startedAt),
		finishedAt: toIsoStringOrNull(deployment.finishedAt),
		createdAt: deployment.createdAt.toISOString(),
		updatedAt: deployment.updatedAt.toISOString(),
	};
}

export const listDeploymentsQuerySchema = z.strictObject({
	...cursorPageQueryShape,
	serviceId: z
		.uuid()
		.optional()
		.meta({ description: 'Only deployments of this service' }),
	environmentId: z
		.uuid()
		.optional()
		.meta({ description: 'Only deployments of services in this environment' }),
	projectId: z
		.uuid()
		.optional()
		.meta({ description: 'Only deployments of services in this project' }),
	kind: deploymentKindSchema.optional(),
	status: deploymentStatusSchema.optional(),
	q: z.string().max(MAXIMUM_SEARCH_QUERY_LENGTH).optional().meta({
		description:
			'Partial match on the title, or on the name of the service, environment or project',
	}),
});

export type ListDeploymentsQueryDto = z.output<
	typeof listDeploymentsQuerySchema
>;

export const deploymentListItemSchema = contract(
	'DeploymentListItem',
	deploymentSchema.extend({
		service: serviceSummarySchema.nullable().meta({
			description: 'Service the deployment belongs to or runs for',
		}),
	})
);

export type DeploymentListItemDto = z.input<typeof deploymentListItemSchema>;

export const deploymentPageSchema = cursorPage(
	'DeploymentPage',
	deploymentListItemSchema
);

export type DeploymentPageDto = z.input<typeof deploymentPageSchema>;

export const deploymentQueueSchema = contract(
	'DeploymentQueue',
	z.object({
		items: z.array(deploymentListItemSchema).meta({
			description: 'Queued and running deployments, newest first',
		}),
	})
);

export type DeploymentQueueDto = z.input<typeof deploymentQueueSchema>;

export interface DeploymentListEntry {
	deployment: Deployment;
	service: ServiceSummary | null;
}

export function toDeploymentListItemDto({
	deployment,
	service,
}: DeploymentListEntry): DeploymentListItemDto {
	return { ...toDeploymentDto(deployment), service };
}
