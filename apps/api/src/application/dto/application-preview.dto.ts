/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { APPLICATION_LIMITS } from '@snapflow/schemas/application/constants/application.constants';
import {
	DOMAIN_LIMITS,
	DOMAIN_MESSAGES,
} from '@snapflow/schemas/domain/constants/domain.constants';
import * as z from 'zod';
import { routePath } from '../../domain/dto/domain.dto';
import type { Application } from '../entities/application.entity';

export const previewSettingsShape = {
	isPreviewDeploymentsActive: z.boolean().meta({
		description:
			'Deploy a preview for every pull request into the branch of the application. Applications with a GitHub, GitLab, Gitea or Bitbucket source get previews; GitLab, Gitea and Bitbucket send their merge request or pull request events to the deploy webhook.',
	}),
	previewLabels: z.array(z.string()).nullable().meta({
		description:
			'A pull request needs one of these labels to get a preview; null accepts every pull request',
	}),
	previewPort: z.int().meta({
		description: 'Container port the preview host routes to',
	}),
	previewPath: z.string(),
	previewHttps: z.boolean().meta({
		description: 'Redirect plain HTTP of the preview host to HTTPS',
	}),
	previewLimit: z.int().meta({
		description: 'Previews the application can have at the same time',
	}),
	previewRequireCollaboratorPermissions: z.boolean().meta({
		description:
			'Only deploy pull requests whose author can write to the repository',
	}),
	previewJoinsEnvironmentNetwork: z.boolean().meta({
		description:
			'Let previews reach the other services of the environment. Off by default, because previews run code that is not reviewed yet.',
	}),
};

const previewSettingsSchema = z.object(previewSettingsShape);

type PreviewSettings = z.output<typeof previewSettingsSchema>;

export const PREVIEW_SETTING_FIELDS = Object.keys(
	previewSettingsShape
) as readonly (keyof PreviewSettings)[];

const previewLabel = z
	.string()
	.trim()
	.nonempty()
	.max(APPLICATION_LIMITS.PREVIEW_LABEL_LENGTH);

export const updatePreviewSettingsShape = {
	isPreviewDeploymentsActive:
		previewSettingsShape.isPreviewDeploymentsActive.optional(),
	previewLabels: z
		.array(previewLabel)
		.max(APPLICATION_LIMITS.PREVIEW_LABELS)
		.nullable()
		.optional()
		.meta({
			description:
				'A pull request needs one of these labels to get a preview; null or an empty list accepts every pull request',
		}),
	previewPort: z
		.int()
		.min(DOMAIN_LIMITS.MINIMUM_PORT, DOMAIN_MESSAGES.PORT_MINIMUM)
		.max(DOMAIN_LIMITS.MAXIMUM_PORT, DOMAIN_MESSAGES.PORT_MAXIMUM)
		.optional()
		.meta({
			description:
				'Container port the preview host routes to; applies when a preview deploys again',
		}),
	previewPath: routePath(
		'Path prefix the preview host routes; applies when a preview deploys again'
	).optional(),
	previewHttps: previewSettingsShape.previewHttps.optional(),
	previewLimit: z
		.int()
		.positive()
		.max(APPLICATION_LIMITS.PREVIEWS)
		.optional()
		.meta({
			description:
				'Previews the application can have at the same time; more pull requests get none until one closes',
		}),
	previewRequireCollaboratorPermissions:
		previewSettingsShape.previewRequireCollaboratorPermissions.optional(),
	previewJoinsEnvironmentNetwork:
		previewSettingsShape.previewJoinsEnvironmentNetwork.optional(),
};

export function toPreviewSettings(application: Application): PreviewSettings {
	return {
		isPreviewDeploymentsActive: application.isPreviewDeploymentsActive,
		previewLabels: application.previewLabels,
		previewPort: application.previewPort,
		previewPath: application.previewPath,
		previewHttps: application.previewHttps,
		previewLimit: application.previewLimit,
		previewRequireCollaboratorPermissions:
			application.previewRequireCollaboratorPermissions,
		previewJoinsEnvironmentNetwork: application.previewJoinsEnvironmentNetwork,
	};
}
