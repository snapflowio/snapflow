/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { applicationSourceTypeSchema } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { queryBoolean } from '@snapflow/schemas/common/fields/query.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { gpuTypeSchema } from '@snapflow/schemas/gpu/schemas/gpu-type.schema';
import { cancelPreviousDeploymentsSchema } from '@snapflow/schemas/service/enums/cancel-previous-deployments.enum';
import { triggerTypeSchema } from '@snapflow/schemas/service/enums/trigger-type.enum';
import { deploymentCommandField } from '@snapflow/schemas/service/fields/deployment-command.field';
import { envFileField } from '@snapflow/schemas/service/fields/env-file.field';
import { startCommandField } from '@snapflow/schemas/service/fields/start-command.field';
import * as z from 'zod';
import { expectedTextField } from '../../common/dto/fields/expected-text.field';
import { positiveInt32 } from '../../common/dto/fields/number.field';
import { toGitSourceFields } from '../../git-source/dto/git-source.dto';
import {
	providerSource,
	remoteSource,
} from '../../git-source/utils/git-source.util';
import { serviceSchema, toServiceDto } from '../../service/dto/service.dto';
import {
	createServiceShape,
	serviceRuntimeSettingsShape,
	toServiceRuntimeSettings,
	updateServiceShape,
} from '../../service/dto/service-settings.dto';
import type { Service } from '../../service/entities/service.entity';
import { type TagDto, tagSchema } from '../../tag/dto/tag.dto';
import { sandboxGpu } from '../../workload/dto/fields/resource.field';
import { BUILD_PATH_COLUMNS } from '../constants/application-source.constants';
import type { Application } from '../entities/application.entity';
import {
	previewSettingsShape,
	toPreviewSettings,
	updatePreviewSettingsShape,
} from './application-preview.dto';
import { applicationSourceShape } from './application-source.dto';

const envText = (description: string) => envFileField.meta({ description });

export const applicationSchema = contract(
	'Application',
	serviceSchema.extend({
		sourceType: applicationSourceTypeSchema,
		dockerImage: z.string().nullable(),
		registryUsername: z.string().nullable(),
		registryUrl: z.string().nullable(),
		hasRegistryPassword: z.boolean(),
		...applicationSourceShape,
		env: z.string().nullable().meta({
			description:
				'Service variables in dotenv format; null without the env_vars read permission',
		}),
		buildArgs: z.string().nullable(),
		buildSecrets: z.string().nullable(),
		previewEnv: z.string().nullable().meta({
			description:
				'Variables of preview deployments in dotenv format; null without the env_vars read permission',
		}),
		previewBuildArgs: z.string().nullable(),
		previewBuildSecrets: z.string().nullable(),
		...previewSettingsShape,
		createEnvFile: z.boolean(),
		triggerType: triggerTypeSchema,
		cancelPreviousDeployments: cancelPreviousDeploymentsSchema,
		rollbackActive: z.boolean(),
		refreshToken: z.string().nullable().meta({
			description:
				'Token of the deploy webhook URL; null without the services deploy permission',
		}),
		command: z.string().nullable(),
		preDeployCommand: z.string().nullable(),
		postDeployCommand: z.string().nullable(),
		...serviceRuntimeSettingsShape,
		tags: z.array(tagSchema),
	})
);

export type ApplicationDto = z.input<typeof applicationSchema>;

export interface ApplicationSecrets {
	env: string;
	buildArgs: string;
	buildSecrets: string;
	previewEnv: string;
	previewBuildArgs: string;
	previewBuildSecrets: string;
}

function buildSource(
	application: Application,
	type: GitProviderType
): ApplicationDto['github'] {
	const source = providerSource(application, type);
	return (
		source && { ...source, buildPath: application[BUILD_PATH_COLUMNS[type]] }
	);
}

export function toApplicationDto(
	service: Service,
	application: Application,
	secrets: ApplicationSecrets,
	tags: TagDto[]
): ApplicationDto {
	const remote = remoteSource(application);
	return {
		...toServiceDto(service),
		sourceType: application.sourceType,
		dockerImage: application.dockerImage,
		registryUsername: application.registryUsername,
		registryUrl: application.registryUrl,
		hasRegistryPassword: application.encryptedRegistryPassword !== null,
		...toGitSourceFields(application),
		github: buildSource(application, GitProviderType.GITHUB),
		gitlab: buildSource(application, GitProviderType.GITLAB),
		gitea: buildSource(application, GitProviderType.GITEA),
		bitbucket: buildSource(application, GitProviderType.BITBUCKET),
		git: remote && { ...remote, buildPath: application.customGitBuildPath },
		drop: application.dropArchiveHash
			? {
					hash: application.dropArchiveHash,
					buildPath: application.dropBuildPath,
				}
			: null,
		dockerfileContent: application.dockerfileContent,
		buildType: application.buildType,
		dockerfile: application.dockerfile,
		dockerContextPath: application.dockerContextPath,
		dockerBuildStage: application.dockerBuildStage,
		publishDirectory: application.publishDirectory,
		isStaticSpa: application.isStaticSpa,
		cleanCache: application.cleanCache,
		...secrets,
		...toPreviewSettings(application),
		createEnvFile: application.createEnvFile,
		triggerType: application.triggerType,
		cancelPreviousDeployments: application.cancelPreviousDeployments,
		rollbackActive: application.rollbackActive,
		refreshToken: service.refreshToken,
		command: service.command,
		preDeployCommand: service.preDeployCommand,
		postDeployCommand: service.postDeployCommand,
		...toServiceRuntimeSettings(service),
		tags,
	};
}

export const createApplicationSchema = contract(
	'CreateApplication',
	z.strictObject({
		...createServiceShape,
		generateDomain: z.boolean().default(false).meta({
			description:
				'Add a free host on the platform domain to the new application',
		}),
	})
);

export type CreateApplicationDto = z.output<typeof createApplicationSchema>;

export const updateApplicationSchema = contract(
	'UpdateApplication',
	z.strictObject({
		...updateServiceShape,
		gpu: sandboxGpu.optional().meta({
			description: 'GPUs of each replica; 0 removes the GPU request',
		}),
		gpuType: gpuTypeSchema.nullable().optional().meta({
			description: 'GPU model each replica needs; null accepts any',
		}),
		interruptible: z.boolean().optional().meta({
			description:
				'Run at the interruptible price; the host or on-demand work may stop it. A GPU that draws the screen of its host needs this',
		}),
		replicas: positiveInt32.optional(),
		command: startCommandField.nullable().optional().meta({
			description:
				"Replaces the image entrypoint. Split into words with shell quoting rules but not run in a shell, so wrap shell syntax in sh -c '…'.",
		}),
		preDeployCommand: deploymentCommandField.nullable().optional().meta({
			description:
				'Shell command a deployment runs once in the new version before it receives traffic; a failure fails the deployment. Reloads and rollbacks do not run it.',
			example: 'php artisan migrate --force',
		}),
		postDeployCommand: deploymentCommandField.nullable().optional().meta({
			description:
				'Shell command a deployment runs once in the new version after it receives traffic; a failure is only logged. Reloads and rollbacks do not run it.',
			example: 'php artisan cache:warm',
		}),
		autoDeploy: z.boolean().optional(),
		triggerType: triggerTypeSchema.optional(),
		cancelPreviousDeployments: cancelPreviousDeploymentsSchema.optional(),
		rollbackActive: z.boolean().optional(),
		...updatePreviewSettingsShape,
	})
);

export type UpdateApplicationDto = z.output<typeof updateApplicationSchema>;

export const saveApplicationEnvironmentSchema = contract(
	'SaveApplicationEnvironment',
	z.strictObject({
		env: envText(
			'Service variables in dotenv format; values may reference project.KEY, environment.KEY, KEY and secret.NAME inside a dollar sign and double braces'
		).optional(),
		buildArgs: envText('Build arguments in dotenv format').optional(),
		buildSecrets: envText('Build secrets in dotenv format').optional(),
		previewEnv: envText(
			'Variables of preview deployments in dotenv format. Previews never get the service variables; code in a pull request can read everything set here.'
		).optional(),
		previewBuildArgs: envText(
			'Build arguments of preview deployments in dotenv format'
		).optional(),
		previewBuildSecrets: envText(
			'Build secrets of preview deployments in dotenv format'
		).optional(),
		expectedEnv: expectedTextField,
		expectedBuildArgs: expectedTextField,
		expectedBuildSecrets: expectedTextField,
		expectedPreviewEnv: expectedTextField,
		expectedPreviewBuildArgs: expectedTextField,
		expectedPreviewBuildSecrets: expectedTextField,
		createEnvFile: z.boolean().optional().meta({
			description:
				'Write the service variables to a .env file next to the Dockerfile before the build; they can end up in image layers',
		}),
	})
);

export type SaveApplicationEnvironmentDto = z.output<
	typeof saveApplicationEnvironmentSchema
>;

export const deleteApplicationQuerySchema = z.strictObject({
	deleteVolumes: queryBoolean().meta({
		description:
			'Also delete the data volume; by default it stays as a detached volume',
	}),
	deleteBackupFiles: queryBoolean().meta({
		description:
			'Also delete the files its backups wrote to destinations; by default they stay and can still be restored',
	}),
});

export type DeleteApplicationQueryDto = z.output<
	typeof deleteApplicationQuerySchema
>;
