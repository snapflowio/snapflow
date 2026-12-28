/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ApplicationSourceType } from '@snapflow/schemas/application/enums/application-source-type.enum';
import { BuildService } from '../../build/services/build.service';
import {
	type BuiltImage,
	type ServiceBuildRequest,
	type ServiceBuildSource,
	ServiceBuildSourceKind,
} from '../../build/types/service-build.types';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import type { GitCheckout } from '../../git-provider/types/git-checkout.types';
import { GitSourceCheckoutService } from '../../git-source/services/git-source-checkout.service';
import { activeGitSource } from '../../git-source/utils/git-source.util';
import { sourceVariables } from '../../git-source/utils/source-variables.util';
import type { BuildSourcePatch } from '../../machine/dto/contract/image-build.dto';
import { ImageBuildKind } from '../../machine/enums/image-build-kind.enum';
import { ServiceEnvResolver } from '../../service/services/configuration/service-env-resolver.service';
import {
	ServiceSecretCipher,
	ServiceSecretField,
} from '../../service/services/configuration/service-secret-cipher.service';
import { ServicePlacementService } from '../../service/services/relocation/service-placement.service';
import { envFileContent } from '../../service/utils/env/env-file.util';
import { BUILD_KINDS } from '../constants/application-source.constants';
import type { Application } from '../entities/application.entity';
import { APPLICATION_SOURCE_ERRORS } from '../exceptions/application-source.exception';
import {
	type ApplicationBuildSettings,
	applicationBuildSettingsSchema,
} from '../schemas/application-build-settings.schema';
import { effectiveBuildType } from '../utils/application-build-kind.util';
import { activeBuildPath } from '../utils/application-build-path.util';
import type { ApplicationRecord } from './application.service';
import { ApplicationVariableService } from './application-variable.service';

type BuildDefinition = ServiceBuildRequest['definition'];
type BuildValues = Pick<
	BuildDefinition,
	'variables' | 'arguments' | 'secrets' | 'environmentFile'
>;
type Variables = Readonly<Record<string, string>>;

interface ApplicationBuildInputs {
	env: Variables;
	arguments: Variables;
	secrets: Variables;
	url: Variables;
}

export interface ApplicationBuildVariant {
	previewDeploymentId: string | null;
	checkout(): Promise<GitCheckout>;
	inputs(): Promise<ApplicationBuildInputs>;
	patches?: BuildSourcePatch[];
}

export interface BuiltApplication
	extends Pick<BuiltImage, 'image' | 'registry'> {
	sourceEnv: Variables;
}

@Injectable()
export class ApplicationBuildService {
	constructor(
		private readonly builds: BuildService,
		private readonly checkouts: GitSourceCheckoutService,
		private readonly placements: ServicePlacementService,
		private readonly variables: ApplicationVariableService,
		private readonly env: ServiceEnvResolver,
		private readonly cipher: ServiceSecretCipher
	) {}

	async build(
		context: DeploymentStepContext,
		record: ApplicationRecord,
		patches: BuildSourcePatch[]
	): Promise<BuiltApplication> {
		const built = await this.buildVariant(context, record, {
			previewDeploymentId: null,
			checkout: () => this.checkout(context, record),
			inputs: () => this.inputs(record),
			patches,
		});
		const source = activeGitSource(record.application);
		return {
			image: built.image,
			registry: built.registry,
			sourceEnv: source ? sourceVariables(source.branch, built.revision) : {},
		};
	}

	private async checkout(
		context: DeploymentStepContext,
		{ service, application }: ApplicationRecord
	): Promise<GitCheckout> {
		const checkout = await this.checkouts.checkout(
			context,
			service,
			application
		);
		if (!checkout) throw APPLICATION_SOURCE_ERRORS.notDeployable();
		return checkout;
	}

	buildVariant(
		context: DeploymentStepContext,
		record: ApplicationRecord,
		variant: ApplicationBuildVariant
	): Promise<BuiltImage> {
		return this.builds.run(context, record.service.appName, () =>
			this.request(record, variant)
		);
	}

	private async request(
		record: ApplicationRecord,
		variant: ApplicationBuildVariant
	): Promise<ServiceBuildRequest> {
		const { service, application } = record;
		const kind = BUILD_KINDS[effectiveBuildType(application)];
		const settings = sourceSettings(kind, application);
		const placement = (await this.placements.resolve(service)).request;
		const source = await this.source(application, variant);
		return {
			service,
			previewDeploymentId: variant.previewDeploymentId,
			cacheScope: variant.previewDeploymentId ?? service.id,
			definition: {
				kind,
				...settings,
				singlePageApp: application.isStaticSpa,
				cleanCache: application.cleanCache,
				...(await this.values(kind, application, variant, source)),
			},
			placement,
			source,
			patches: variant.patches ?? [],
		};
	}

	private async source(
		application: Application,
		variant: ApplicationBuildVariant
	): Promise<ServiceBuildSource> {
		switch (application.sourceType) {
			case ApplicationSourceType.DOCKERFILE:
				return { kind: ServiceBuildSourceKind.DOCKERFILE };
			case ApplicationSourceType.DROP:
				if (!application.dropArchiveHash) {
					throw APPLICATION_SOURCE_ERRORS.notDeployable();
				}
				return {
					kind: ServiceBuildSourceKind.ARCHIVE,
					hash: application.dropArchiveHash,
				};
			default:
				return {
					kind: ServiceBuildSourceKind.GIT,
					checkout: await variant.checkout(),
					submodules: application.enableSubmodules,
					lfs: application.enableLfs,
				};
		}
	}

	private async values(
		kind: ImageBuildKind,
		application: Application,
		variant: ApplicationBuildVariant,
		source: ServiceBuildSource
	): Promise<BuildValues> {
		if (kind === ImageBuildKind.STATIC) {
			return { variables: {}, arguments: {}, secrets: {} };
		}
		const inputs = await variant.inputs();
		const checkout =
			source.kind === ServiceBuildSourceKind.GIT ? source.checkout : null;
		if (kind === ImageBuildKind.DOCKERFILE) {
			return {
				variables: {
					...inputs.url,
					...(checkout && sourceVariables(checkout.branch, checkout.commit)),
				},
				arguments: inputs.arguments,
				secrets: inputs.secrets,
				environmentFile: application.createEnvFile
					? envFileContent(inputs.env)
					: undefined,
			};
		}
		return {
			variables: {
				...inputs.url,
				...(checkout && sourceVariables(checkout.branch, null)),
			},
			arguments: {},
			secrets: { ...inputs.env, ...inputs.arguments, ...inputs.secrets },
		};
	}

	private async inputs({
		service,
		application,
	}: ApplicationRecord): Promise<ApplicationBuildInputs> {
		const [env, buildArguments, secrets, url] = await Promise.all([
			this.env.resolve(service),
			this.env.resolveText(
				service,
				this.cipher.open(
					service,
					ServiceSecretField.BUILD_ARGS,
					application.encryptedBuildArgs
				)
			),
			this.env.resolveText(
				service,
				this.cipher.open(
					service,
					ServiceSecretField.BUILD_SECRETS,
					application.encryptedBuildSecrets
				)
			),
			this.variables.url(service.id),
		]);
		return { env, arguments: buildArguments, secrets, url };
	}
}

function sourceSettings(
	kind: ImageBuildKind,
	application: Application
): Partial<BuildDefinition> {
	const settings = buildSettings(application, activeBuildPath(application));
	if (application.sourceType !== ApplicationSourceType.DOCKERFILE) {
		return kindSettings(kind, settings);
	}
	if (!application.dockerfileContent) {
		throw APPLICATION_SOURCE_ERRORS.notDeployable();
	}
	return {
		dockerfile: application.dockerfileContent,
		target: settings.dockerBuildStage,
	};
}

function buildSettings(
	application: Application,
	buildPath: string | null
): ApplicationBuildSettings {
	const settings = applicationBuildSettingsSchema.safeParse({
		...application,
		buildPath,
	});
	if (settings.success) return settings.data;
	const fields = settings.error.issues.map(({ path }) => path.join('.'));
	throw APPLICATION_SOURCE_ERRORS.buildSettingsInvalid([...new Set(fields)]);
}

function kindSettings(
	kind: ImageBuildKind,
	{
		buildPath,
		dockerfile,
		dockerContextPath,
		dockerBuildStage,
		publishDirectory,
	}: ApplicationBuildSettings
): Partial<BuildDefinition> {
	if (kind === ImageBuildKind.DOCKERFILE) {
		return {
			directory: buildPath,
			dockerfilePath: dockerfile,
			contextPath: dockerContextPath,
			target: dockerBuildStage,
		};
	}
	return { directory: buildPath, publishDirectory };
}
