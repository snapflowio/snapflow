/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { deployWebhookIgnoredReasonSchema } from '@snapflow/schemas/deployment/enums/deploy-webhook-ignored-reason.enum';
import * as z from 'zod';
import { deploymentSchema } from '../../deployment/dto/deployment.dto';
import { PreviewOutcome } from '../../preview-deployment/enums/preview-outcome.enum';
import type { PreviewResult } from '../../preview-deployment/types/pull-request.types';

export const deployWebhookSchema = contract(
	'DeployWebhook',
	z.object({
		url: z.url().meta({
			description:
				'Address for push webhooks of the git provider or image registry; anyone who has it can deploy the service',
		}),
	})
);

export type DeployWebhookDto = z.input<typeof deployWebhookSchema>;

export const previewOutcomeSchema = contract(
	'PreviewOutcome',
	z.enum(PreviewOutcome).meta({
		description: 'What a pull request event did to a preview',
	})
);

export const deployWebhookResultSchema = contract(
	'DeployWebhookResult',
	z.object({
		deploymentId: z.string().nullable().meta({
			description:
				'Deployment the push or pull request event queued; null when nothing was queued',
		}),
		ignored: z
			.object({
				reason: deployWebhookIgnoredReasonSchema,
				message: z.string().meta({
					description: 'What kept the push from deploying',
				}),
			})
			.nullable()
			.meta({ description: 'Why the push was ignored; null when it deploys' }),
		preview: z
			.object({
				previewDeploymentId: z.string().nullable(),
				outcome: previewOutcomeSchema,
				message: z.string().meta({
					description: 'What happened to the preview and what to do next',
				}),
			})
			.nullable()
			.meta({
				description:
					'What a merge request or pull request event did to the preview of the application; null for other events',
			}),
	})
);

export type DeployWebhookResultDto = z.input<typeof deployWebhookResultSchema>;

export interface GithubWebhookResult {
	services: (DeployWebhookResultDto & { serviceId: string })[];
	previews: PreviewResult[];
	message?: string;
}

export const deployByTagSchema = contract(
	'DeployByTag',
	z.strictObject({
		tag: z.string().nonempty().meta({
			description: 'Name of the tag whose services are deployed',
			example: 'production',
		}),
	})
);

export type DeployByTagDto = z.output<typeof deployByTagSchema>;

export const deployByTagResultSchema = contract(
	'DeployByTagResult',
	z.object({
		deployments: z.array(deploymentSchema).meta({
			description: 'The queued deployment of each service with the tag',
		}),
	})
);

export type DeployByTagResultDto = z.input<typeof deployByTagResultSchema>;
