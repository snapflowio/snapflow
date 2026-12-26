/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryBoolean } from '@snapflow/schemas/common/fields/query.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { composeSourceTypeSchema } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { cancelPreviousDeploymentsSchema } from '@snapflow/schemas/service/enums/cancel-previous-deployments.enum';
import { triggerTypeSchema } from '@snapflow/schemas/service/enums/trigger-type.enum';
import { envFileField } from '@snapflow/schemas/service/fields/env-file.field';
import * as z from 'zod';
import { expectedTextField } from '../../common/dto/fields/expected-text.field';
import {
	gitSourceShape,
	toGitSourceFields,
} from '../../git-source/dto/git-source.dto';
import { workloadPodSchema } from '../../machine/dto/contract/workload-pod.dto';
import { serviceSchema, toServiceDto } from '../../service/dto/service.dto';
import {
	createServiceShape,
	updateServiceShape,
} from '../../service/dto/service-settings.dto';
import { tagSchema } from '../../tag/dto/tag.dto';
import { sandboxGpu } from '../../workload/dto/fields/resource.field';
import type { ComposeRecord } from '../types/compose-project.types';

export const composeSchema = contract(
	'Compose',
	serviceSchema.extend({
		sourceType: composeSourceTypeSchema,
		composeFile: z.string().nullable().meta({
			description:
				'Content of the Compose file written in the editor; null without the env_vars read permission',
		}),
		composePath: z.string(),
		...gitSourceShape,
		env: z.string().nullable().meta({
			description:
				'Variables in dotenv format; null without the env_vars read permission',
		}),
		createEnvFile: z.boolean(),
		templateId: z.string().nullable().meta({
			description:
				'Template the project was created from; null when it was not created from a template',
			example: 'ghost',
		}),
		triggerType: triggerTypeSchema,
		cancelPreviousDeployments: cancelPreviousDeploymentsSchema,
		refreshToken: z.string().nullable().meta({
			description:
				'Token of the deploy webhook URL; null without the services deploy permission',
		}),
		dataVolumeId: z.string().nullable(),
		tags: z.array(tagSchema),
	})
);

export type ComposeDto = z.input<typeof composeSchema>;

export function toComposeDto(
	{ service, compose }: ComposeRecord,
	opened: Pick<ComposeDto, 'env' | 'composeFile' | 'tags'>
): ComposeDto {
	return {
		...toServiceDto(service),
		sourceType: compose.sourceType,
		composePath: compose.composePath,
		...toGitSourceFields(compose),
		createEnvFile: compose.createEnvFile,
		templateId: compose.templateId,
		triggerType: compose.triggerType,
		cancelPreviousDeployments: compose.cancelPreviousDeployments,
		refreshToken: service.refreshToken,
		dataVolumeId: service.dataVolumeId,
		...opened,
	};
}

export const createComposeSchema = contract(
	'CreateCompose',
	z.strictObject(createServiceShape)
);

export type CreateComposeDto = z.output<typeof createComposeSchema>;

export const updateComposeSchema = contract(
	'UpdateCompose',
	z
		.strictObject(updateServiceShape)
		.omit({
			args: true,
			healthCheck: true,
			restartPolicy: true,
			stopGracePeriodSeconds: true,
			shmSizeBytes: true,
			ulimits: true,
		})
		.extend({
			gpu: sandboxGpu.optional().meta({
				description:
					'GPUs of the project; the services that ask for a GPU in the Compose file share them',
			}),
			gpuType: gpuTypeSchema.nullable().optional(),
			interruptible: z.boolean().optional().meta({
				description:
					'Run at the interruptible price; the host or on-demand work may stop it. A GPU that draws the screen of its host needs this',
			}),
			autoDeploy: z.boolean().optional(),
			triggerType: triggerTypeSchema.optional(),
			cancelPreviousDeployments: cancelPreviousDeploymentsSchema.optional(),
		})
);

export type UpdateComposeDto = z.output<typeof updateComposeSchema>;

export const saveComposeEnvironmentSchema = contract(
	'SaveComposeEnvironment',
	z.strictObject({
		env: envFileField.optional().meta({
			description:
				'Variables in dotenv format. The Compose file uses them by name; values may reference project.KEY, environment.KEY, KEY and secret.NAME inside a dollar sign and double braces. As in Compose, a dollar sign with a name in braces, or with the bare name of another variable of the project, is replaced with that variable, two dollar signs give one, and every other dollar sign stays as typed',
		}),
		expectedEnv: expectedTextField,
		createEnvFile: z.boolean().optional().meta({
			description:
				'Write the variables to a .env file next to the Compose file, so env_file: .env passes them to a service',
		}),
	})
);

export type SaveComposeEnvironmentDto = z.output<
	typeof saveComposeEnvironmentSchema
>;

export const deleteComposeQuerySchema = z.strictObject({
	deleteVolumes: queryBoolean().meta({
		description:
			'Also delete the data volume with the volumes of every service; by default it stays as a detached volume',
	}),
	deleteBackupFiles: queryBoolean().meta({
		description:
			'Also delete the files its backups wrote to destinations; by default they stay and can still be restored',
	}),
});

export type DeleteComposeQueryDto = z.output<typeof deleteComposeQuerySchema>;

export const composeServicesQuerySchema = z.strictObject({
	latest: queryBoolean().meta({
		description:
			'Read the newest Compose file instead of the one of the last deployment',
	}),
});

export type ComposeServicesQueryDto = z.output<
	typeof composeServicesQuerySchema
>;

export const composeServicesSchema = contract(
	'ComposeServices',
	z.object({
		services: z.array(
			contract(
				'ComposeService',
				z.object({
					name: z.string(),
					image: z.string().nullable(),
				})
			)
		),
	})
);

export type ComposeServicesDto = z.input<typeof composeServicesSchema>;

export const composeConvertedSchema = contract(
	'ComposeConverted',
	z.object({
		config: z.string().nullable().meta({
			description:
				'Compose file of the last deployment as YAML, in canonical form with its variables filled in; environment values are hidden. Null before the first deployment',
		}),
		pod: workloadPodSchema.nullable().meta({
			description:
				'Containers the machine runs; null when the project does not run',
		}),
		warnings: z.array(z.string()).meta({
			description: 'Parts of the Compose file that have no effect',
		}),
	})
);

export type ComposeConvertedDto = z.input<typeof composeConvertedSchema>;
