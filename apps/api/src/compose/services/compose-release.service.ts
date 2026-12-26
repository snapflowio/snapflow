/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { COMPOSE_DEFAULTS } from '@snapflow/schemas/compose/constants/compose.constants';
import { ComposeSourceType } from '@snapflow/schemas/compose/enums/compose-source-type.enum';
import { FilesImageService } from '../../build/services/files-image.service';
import { ServiceBuildSourceKind } from '../../build/types/service-build.types';
import { checkoutInputs } from '../../build/utils/build-git-source.util';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import type { GitCheckout } from '../../git-provider/types/git-checkout.types';
import { GitSourceCheckoutService } from '../../git-source/services/git-source-checkout.service';
import { buildPatches } from '../../git-source/utils/build-patch.util';
import { sourceVariables } from '../../git-source/utils/source-variables.util';
import { ServiceEnvResolver } from '../../service/services/configuration/service-env-resolver.service';
import { ServicePatchService } from '../../service/services/configuration/service-patch.service';
import { ServiceMountService } from '../../service/services/data/service-mount.service';
import { ServiceWorkloadService } from '../../service/services/runtime/service-workload.service';
import type { ServicePodSource } from '../../service/types/service-deployment.types';
import {
	assertSecretsFit,
	type SealedEnv,
	secretPlaceholders,
} from '../../service/utils/env/env-resolution.util';
import { withPodImages } from '../../service/utils/rollout/service-release.util';
import { runtimeEntries } from '../../service/utils/service-configuration.util';
import { COMPOSE_STEP, COMPOSE_VARIABLE } from '../constants/compose.constants';
import {
	COMPOSE_PROBLEMS,
	COMPOSE_WARNINGS,
} from '../constants/compose-message.constants';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';
import { composeRoutes } from '../queries/compose-route.query';
import type {
	ComposeProject,
	ComposeRecord,
} from '../types/compose-project.types';
import { composeEnvFile } from '../utils/compose-env-file.util';
import { composePod } from '../utils/compose-pod-mapper.util';
import { openSecrets } from '../utils/compose-secret-env.util';
import { mountedFiles } from '../utils/compose-source-tree.util';
import { interpolateComposeVariables } from '../utils/compose-variables.util';
import { ComposeFileCipher } from './compose-file-cipher.service';
import { ComposeImageService } from './compose-image.service';
import {
	type ComposePreparationInputs,
	ComposePreparationService,
} from './compose-preparation.service';
import { openComposeProject } from './compose-project-store.service';
import { ComposeSourceService } from './compose-source.service';

@Injectable()
export class ComposeReleaseService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly checkouts: GitSourceCheckoutService,
		private readonly patches: ServicePatchService,
		private readonly env: ServiceEnvResolver,
		private readonly mounts: ServiceMountService,
		private readonly workloads: ServiceWorkloadService,
		private readonly files: ComposeFileCipher,
		private readonly preparation: ComposePreparationService,
		private readonly images: ComposeImageService,
		private readonly filesImages: FilesImageService,
		private readonly sources: ComposeSourceService
	) {}

	async resolve(
		context: DeploymentStepContext,
		record: ComposeRecord
	): Promise<ServicePodSource> {
		const { service, compose } = record;
		const { organizationId, id } = service;
		const checkout = await this.checkout(context, record);
		const env = await this.env.resolveSealed(service);
		const patches = await this.patches.enabledForService(organizationId, id);
		const mounts = await this.mounts.listForService(organizationId, id);
		const sourcePatches = checkout ? buildPatches(patches) : [];
		const { variables, unset } = interpolateComposeVariables({
			[COMPOSE_VARIABLE.APP_NAME]: service.appName,
			[COMPOSE_VARIABLE.PROJECT_NAME]: service.appName,
			...(checkout && sourceVariables(checkout.branch, checkout.commit)),
			...env.env,
		});
		if (unset.length > 0) {
			await context.log(unset.map(COMPOSE_WARNINGS.variableUnset));
		}
		const composePath = checkout
			? compose.composePath
			: COMPOSE_DEFAULTS.COMPOSE_PATH;
		const environmentFile = compose.createEnvFile
			? composeEnvFile(composePath, variables)
			: undefined;
		const project = await this.prepare(context, record, checkout, {
			composePath,
			variables,
			patches: sourcePatches,
			environmentFile: environmentFile?.content,
			mountedFiles: mountedFiles(mounts),
		});
		assertSecretsUsable(project, env.secrets);
		const { filesImageDigest } = project;
		const running = await this.workloads.currentPod(id);
		const mapped = composePod({
			project,
			hasRepository: checkout !== null,
			mounts,
			variables,
			secrets: env.secrets,
			routes: await composeRoutes(this.entityManager.fork(), id),
			previousPorts: running?.ports ?? [],
			gpu: service.gpu > 0,
			filesImage:
				filesImageDigest &&
				this.filesImages.reference(service, filesImageDigest),
			environmentFile,
		});
		if (mapped.warnings.length > 0) await context.log([...mapped.warnings]);
		const built = await this.images.build(context, record, project, {
			checkout,
			patches: sourcePatches,
			secrets: env.secrets,
			buildSecrets: mapped.buildSecrets,
		});
		const pod = withPodImages(
			mapped.pod,
			({ name, image }) => built.get(name) ?? image
		);
		return {
			pod,
			env: mapped.env,
			registries: await this.images.registries(service, pod),
			configuration: [
				...this.sources.configuration(record, patches),
				...runtimeEntries(service, openedEnv(env), mounts),
			],
		};
	}

	private async checkout(
		context: DeploymentStepContext,
		record: ComposeRecord
	): Promise<GitCheckout | null> {
		const { service, compose } = record;
		if (compose.sourceType === ComposeSourceType.RAW) {
			if (this.files.open(record).trim()) return null;
			throw COMPOSE_ERRORS.notDeployable();
		}
		const checkout = await this.checkouts.checkout(context, service, compose);
		if (!checkout) throw COMPOSE_ERRORS.notDeployable();
		return checkout;
	}

	private prepare(
		context: DeploymentStepContext,
		record: ComposeRecord,
		checkout: GitCheckout | null,
		inputs: Pick<
			ComposePreparationInputs,
			| 'composePath'
			| 'variables'
			| 'patches'
			| 'environmentFile'
			| 'mountedFiles'
		>
	): Promise<ComposeProject> {
		const { service, compose } = record;
		const source = checkout
			? {
					image: `${checkout.url}@${checkout.commit}`,
					checkout: async () =>
						checkoutInputs({
							kind: ServiceBuildSourceKind.GIT,
							checkout: {
								...checkout,
								authentication: await checkout.authenticate(),
							},
							submodules: compose.enableSubmodules,
							lfs: compose.enableLfs,
						}),
				}
			: {
					image: service.appName,
					composeFile: this.files.open(record),
				};
		return context.step(COMPOSE_STEP.PREPARE, async () =>
			openComposeProject(
				await this.preparation.prepare(context, service, {
					...source,
					...inputs,
				})
			)
		);
	}
}

function assertSecretsUsable(
	project: ComposeProject,
	secrets: SealedEnv['secrets']
): void {
	const text = JSON.stringify(project);
	const unknown = secretPlaceholders(text).some(
		(placeholder) => !(placeholder in secrets)
	);
	if (unknown) {
		throw COMPOSE_ERRORS.preparationFailed(COMPOSE_PROBLEMS.secretsChanged);
	}
	assertSecretsFit(text, secrets);
}

function openedEnv({ env, secrets }: SealedEnv): ReadonlyMap<string, string> {
	return new Map(
		Object.entries(env).map(([name, value]) => [
			name,
			openSecrets(value, secrets),
		])
	);
}
