/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { serviceStatusSchema } from '@snapflow/schemas/service/enums/service-status.enum';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import {
	deploymentSchema,
	toDeploymentDto,
} from '../../deployment/dto/deployment.dto';
import type { Deployment } from '../../deployment/entities/deployment.entity';
import type { Domain } from '../../domain/entities/domain.entity';
import { domainUrl } from '../../domain/utils/domain-url.util';
import type { PreviewDeployment } from '../entities/preview-deployment.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

export const previewDeploymentSchema = contract(
	'PreviewDeployment',
	z.object({
		id: z.string().meta({ description: 'Preview deployment ID' }),
		organizationId: z.string(),
		serviceId: z.string().meta({
			description: 'Application the preview belongs to',
		}),
		appName: z.string(),
		status: serviceStatusSchema,
		url: z.string().nullable().meta({
			description: 'Address of the preview on its generated host',
		}),
		repository: z.string().meta({ example: 'acme/shop' }),
		branch: z.string().meta({ description: 'Branch of the pull request' }),
		commit: z.string().meta({
			description: 'Last commit of the pull request that Snapflow knows',
		}),
		pullRequestNumber: z.int(),
		pullRequestTitle: z.string(),
		pullRequestUrl: z.string(),
		pullRequestAuthor: z.string(),
		deployments: z.array(deploymentSchema).meta({
			description: 'Deployments of the preview, newest first',
		}),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type PreviewDeploymentDto = z.input<typeof previewDeploymentSchema>;

export const previewDeploymentListSchema = contract(
	'PreviewDeploymentList',
	z.object({
		items: z.array(previewDeploymentSchema).meta({
			description: 'Previews of the application, newest first',
		}),
	})
);

export type PreviewDeploymentListDto = z.input<
	typeof previewDeploymentListSchema
>;

export interface PreviewDetails {
	preview: PreviewDeployment;
	domain: Domain | null;
	deployments: readonly Deployment[];
}

export function toPreviewDeploymentDto({
	preview,
	domain,
	deployments,
}: PreviewDetails): PreviewDeploymentDto {
	return {
		id: preview.id,
		organizationId: preview.organizationId,
		serviceId: preview.serviceId,
		appName: preview.appName,
		status: preview.status,
		url: domain && domainUrl(domain),
		repository: preview.repository,
		branch: preview.branch,
		commit: preview.commit,
		pullRequestNumber: preview.pullRequestNumber,
		pullRequestTitle: preview.pullRequestTitle,
		pullRequestUrl: preview.pullRequestUrl,
		pullRequestAuthor: preview.pullRequestAuthor,
		deployments: deployments.map(toDeploymentDto),
		createdAt: preview.createdAt.toISOString(),
		updatedAt: preview.updatedAt.toISOString(),
	};
}
