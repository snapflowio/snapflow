/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { BuildService } from '../../build/services/build.service';
import {
	type ServiceBuildSource,
	ServiceBuildSourceKind,
} from '../../build/types/service-build.types';
import { canonicalJsonDigest } from '../../common/utils/canonical-json.util';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import { GitCheckoutService } from '../../git-provider/services/git-checkout.service';
import type { GitCheckout } from '../../git-provider/types/git-checkout.types';
import { sourceVariables } from '../../git-source/utils/source-variables.util';
import type { BuildSourcePatch } from '../../machine/dto/contract/image-build.dto';
import type { Registry } from '../../registry/entities/registry.entity';
import { RegistrySourceService } from '../../registry/services/registry-source.service';
import type { Service } from '../../service/entities/service.entity';
import { ServicePlacementService } from '../../service/services/relocation/service-placement.service';
import type { SealedEnv } from '../../service/utils/env/env-resolution.util';
import { podImages } from '../../service/utils/rollout/service-release.util';
import type { WorkloadPodSource } from '../../workload/utils/runtime/workload-runtime-spec.util';
import { COMPOSE_STEP } from '../constants/compose.constants';
import { COMPOSE_PROBLEMS } from '../constants/compose-message.constants';
import { COMPOSE_ERRORS } from '../exceptions/compose.exception';
import type { ComposeBuild } from '../schemas/compose-config.schema';
import type {
	ComposeProject,
	ComposeRecord,
	MappedComposePod,
} from '../types/compose-project.types';
import {
	buildDirectory,
	composeBuildDefinition,
	containerBuilds,
	withReusedImages,
} from '../utils/compose-build.util';
import {
	type GitBuildContext,
	gitBuildContext,
} from '../utils/compose-git-context.util';

interface BuildOrigin {
	source: ServiceBuildSource;
	patches: BuildSourcePatch[];
	variables: Readonly<Record<string, string>>;
}

export interface ComposeBuildSource {
	checkout: GitCheckout | null;
	patches: BuildSourcePatch[];
	secrets: SealedEnv['secrets'];
	buildSecrets: MappedComposePod['buildSecrets'];
}

@Injectable()
export class ComposeImageService {
	constructor(
		private readonly builds: BuildService,
		private readonly placements: ServicePlacementService,
		private readonly registrySources: RegistrySourceService,
		private readonly checkouts: GitCheckoutService
	) {}

	async build(
		context: DeploymentStepContext,
		{ service, compose }: ComposeRecord,
		{ config, sourceRoot }: ComposeProject,
		{ checkout, patches, secrets, buildSecrets }: ComposeBuildSource
	): Promise<ReadonlyMap<string, string>> {
		const repository: BuildOrigin = {
			source: checkout
				? {
						kind: ServiceBuildSourceKind.GIT,
						checkout,
						submodules: compose.enableSubmodules,
						lfs: compose.enableLfs,
					}
				: { kind: ServiceBuildSourceKind.DOCKERFILE },
			patches,
			variables: checkout
				? sourceVariables(checkout.branch, checkout.commit)
				: {},
		};
		const origins = new Map<string, Promise<BuildOrigin>>();
		const originOf = (container: string, build: ComposeBuild) => {
			const remote = gitBuildContext(build.context);
			if (!remote) return Promise.resolve(repository);
			const origin =
				origins.get(build.context) ??
				this.remoteOrigin(service.organizationId, container, remote);
			origins.set(build.context, origin);
			return origin;
		};
		const images = new Map<string, string>();
		const built = new Map<string, string>();
		for (const { container, build } of containerBuilds(
			config,
			checkout !== null
		)) {
			const directory = buildDirectory(sourceRoot, build);
			if (directory === null) continue;
			const definition = composeBuildDefinition(
				directory,
				build,
				buildSecrets.get(container) ?? {},
				secrets,
				{}
			);
			const key = canonicalJsonDigest({
				definition,
				remote: gitBuildContext(build.context) && build.context,
			});
			const image =
				built.get(key) ??
				(await context.step(COMPOSE_STEP.BUILD(container), async () => {
					const result = await this.builds.run(context, container, async () => {
						const origin = await originOf(container, build);
						return {
							service,
							previewDeploymentId: null,
							cacheScope: service.id,
							source: origin.source,
							patches: origin.patches,
							definition: { ...definition, variables: origin.variables },
							placement: (await this.placements.resolve(service)).request,
						};
					});
					return result.image;
				}));
			built.set(key, image);
			images.set(container, image);
		}
		return withReusedImages(config, images);
	}

	private async remoteOrigin(
		organizationId: string,
		container: string,
		{ url, reference }: GitBuildContext
	): Promise<BuildOrigin> {
		const checkout = await this.checkouts.publicReferenceCheckout(
			organizationId,
			url,
			reference
		);
		if (!checkout) {
			throw COMPOSE_ERRORS.fileInvalid([
				COMPOSE_PROBLEMS.buildReference(container, url, reference),
			]);
		}
		return {
			source: {
				kind: ServiceBuildSourceKind.GIT,
				checkout,
				submodules: true,
				lfs: false,
			},
			patches: [],
			variables: sourceVariables(reference, checkout.commit),
		};
	}

	async registries(
		service: Service,
		pod: WorkloadPodSource
	): Promise<Record<string, Registry>> {
		const registries: Record<string, Registry> = {};
		for (const image of podImages(pod)) {
			const registry = await this.registryOf(service, image);
			if (registry) registries[image] = registry;
		}
		return registries;
	}

	private async registryOf(
		service: Service,
		image: string
	): Promise<Registry | null> {
		return (
			this.builds.registryOf(service, image) ??
			(await this.registrySources.findOrganizationRegistryByImageName(
				image,
				service.organizationId
			))
		);
	}
}
