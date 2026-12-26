/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { canonicalJson } from '../../common/utils/canonical-json.util';
import { errorMessage } from '../../common/utils/error/error.util';
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import { isDeploymentResumable } from '../../deployment/utils/deployment-resumption.util';
import { DeterministicHmacService } from '../../infra/encryption/services/deterministic-hmac.service';
import type { ImageBuildDefinition } from '../../machine/dto/contract/image-build.dto';
import type { Job } from '../../machine-job/entities/job.entity';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { ResourceType } from '../../machine-job/enums/resource-type.enum';
import { JobSettlementService } from '../../machine-job/services/job-settlement.service';
import { MachineJobDispatchService } from '../../machine-job/services/machine-job-dispatch.service';
import { waitForRoom } from '../../placement/utils/room-wait.util';
import type { Registry } from '../../registry/entities/registry.entity';
import { RegistrySourceService } from '../../registry/services/registry-source.service';
import { SnapshotManagerRegistryService } from '../../registry/services/snapshot-manager-registry.service';
import { registryRepositoryPrefix } from '../../registry/utils/registry-prefix.util';
import {
	BUILD_ABANDONED_REASON,
	BUILD_CAPACITY_WAIT_MINUTES,
	BUILD_DIGEST_ALGORITHM,
	BUILD_GRACE_SECONDS,
	BUILD_LOG,
	BUILD_SECRETS_DIGEST_DOMAIN,
	BUILD_TIMEOUT_SECONDS,
	BUILDER_RESOURCES,
} from '../constants/build.constants';
import { Build } from '../entities/build.entity';
import { BuildStatus } from '../enums/build-status.enum';
import {
	BUILD_ERRORS,
	BuildReservationEndedException,
	BuildSourceUnavailableException,
} from '../exceptions/build.exception';
import type {
	BuiltImage,
	ServiceBuildRequest,
} from '../types/service-build.types';
import {
	buildRepositoryPath,
	builtImageReference,
} from '../utils/build-repository.util';
import {
	authenticatedSource,
	buildSource,
	isSourceAuthenticated,
} from '../utils/build-source.util';
import { BuildReservationService } from './build-reservation.service';
import { BuildReuseService } from './build-reuse.service';

type BuildOutcome = Pick<Build, 'status'> &
	Partial<Pick<Build, 'digest' | 'sizeGiB' | 'errorMessage'>>;

@Injectable()
export class BuildService {
	private readonly logger = new Logger(BuildService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly reservations: BuildReservationService,
		private readonly dispatch: MachineJobDispatchService,
		private readonly jobs: JobSettlementService,
		private readonly registrySources: RegistrySourceService,
		private readonly platformRegistry: SnapshotManagerRegistryService,
		private readonly hmac: DeterministicHmacService,
		private readonly reuses: BuildReuseService
	) {}

	async run(
		context: DeploymentStepContext,
		containerName: string,
		prepare: () => Promise<ServiceBuildRequest>
	): Promise<BuiltImage> {
		const recorded = await this.entityManager.fork().findOne(Build, {
			deploymentId: context.deployment.id,
			containerName,
		});
		if (recorded?.status === BuildStatus.COMPLETED) {
			await context.log([BUILD_LOG.alreadyBuilt]);
			return this.builtImage(recorded);
		}
		if (recorded && recorded.status !== BuildStatus.RUNNING) {
			throw BUILD_ERRORS.failed(recorded.errorMessage);
		}
		if (recorded) {
			await context.log([BUILD_LOG.reattached]);
			return this.complete(context, recorded, prepare);
		}
		const request = await prepare();
		const inputsDigest = this.reuses.inputsDigest(containerName, request);
		const reused = await this.reuses.reuse(
			context,
			containerName,
			request,
			inputsDigest
		);
		if (reused) return this.builtImage(reused);
		return this.complete(
			context,
			await this.start(context, containerName, request, inputsDigest),
			prepare
		);
	}

	private async complete(
		context: DeploymentStepContext,
		build: Build,
		prepare: () => Promise<ServiceBuildRequest>
	): Promise<BuiltImage> {
		const built = this.builtImage(
			await this.settle(context, build).catch((error: unknown) =>
				this.buildAgain(context, build, error, prepare)
			)
		);
		await context.log([BUILD_LOG.built(built.image)]);
		return built;
	}

	private async buildAgain(
		context: DeploymentStepContext,
		failed: Build,
		error: unknown,
		prepare: () => Promise<ServiceBuildRequest>
	): Promise<Build> {
		const sourceUnavailable = error instanceof BuildSourceUnavailableException;
		if (
			context.signal.aborted ||
			!(sourceUnavailable || error instanceof BuildReservationEndedException)
		) {
			throw error;
		}
		const request = await prepare();
		if (sourceUnavailable && !isSourceAuthenticated(request.source)) {
			throw error;
		}
		await this.reservations.release(failed.workloadId);
		await this.entityManager.fork().nativeDelete(Build, { id: failed.id });
		await context.log([BUILD_LOG.startingAgain(errorMessage(error))]);
		return this.settle(
			context,
			await this.start(
				context,
				failed.containerName,
				request,
				this.reuses.inputsDigest(failed.containerName, request)
			)
		);
	}

	registryOf(
		service: ServiceBuildRequest['service'],
		image: string
	): Registry | null {
		const registry = this.platformRegistry.internal();
		const repository = `${registryRepositoryPrefix(registry)}/${buildRepositoryPath(service.organizationId, service.id)}`;
		return image.startsWith(`${repository}@`) ? registry : null;
	}

	private async start(
		context: DeploymentStepContext,
		containerName: string,
		request: ServiceBuildRequest,
		inputsDigest: string
	): Promise<Build> {
		const { service, previewDeploymentId, definition, cacheScope, patches } =
			request;
		const { organizationId } = service;
		const deploymentId = context.deployment.id;
		const source = buildSource(request.source);
		await context.log([BUILD_LOG.placing(definition.kind, source.label)]);
		const id = randomUUID();
		const target = this.platformRegistry.internal();
		const scopeId = previewDeploymentId ?? service.id;
		const path = buildRepositoryPath(organizationId, scopeId);
		const repository = `${registryRepositoryPrefix(target)}/${path}`;
		const sources =
			await this.registrySources.getBuildSourceRegistries(organizationId);
		const build = await waitForRoom(context, {
			noRoom: BUILD_ERRORS.noCapacity,
			minutes: BUILD_CAPACITY_WAIT_MINUTES,
			reserve: async () => {
				const { inputs } = buildSource(
					await authenticatedSource(request.source)
				);
				return this.entityManager.fork().transactional(async (manager) => {
					const { workloadId, machineId, reservation } =
						await this.reservations.reserve(manager, {
							service,
							placement: request.placement,
							image: `${repository}:${id}`,
							deploymentId,
							resources: BUILDER_RESOURCES,
						});
					const job = await this.dispatch.buildImage(manager, {
						machineId,
						resourceType: ResourceType.WORKLOAD,
						resourceId: workloadId,
						image: `${path}:${id}`,
						organizationId,
						definition: this.cacheable(cacheScope, definition),
						...inputs,
						patches,
						timeoutSeconds: BUILD_TIMEOUT_SECONDS,
						reservation,
						registries: { sources, target },
					});
					return manager.create(Build, {
						id,
						organizationId,
						serviceId: service.id,
						previewDeploymentId,
						deploymentId,
						containerName,
						kind: definition.kind,
						inputsDigest,
						status: BuildStatus.RUNNING,
						...source.record,
						repository,
						workloadId,
						machineJobId: job.id,
						machineId,
						startedAt: new Date(),
					});
				});
			},
		});
		const { machineJobId, machineId } = build;
		await context.record({ buildId: id, machineJobId, machineId });
		await context.log([BUILD_LOG.started]);
		return build;
	}

	private cacheable(
		cacheScope: string,
		definition: ServiceBuildRequest['definition']
	): ImageBuildDefinition {
		return {
			...definition,
			cacheScope,
			secretsDigest: this.hmac.derive(
				BUILD_SECRETS_DIGEST_DOMAIN,
				canonicalJson([
					cacheScope,
					definition.variables,
					definition.arguments,
					definition.secrets,
				])
			),
		};
	}

	private async settle(
		context: DeploymentStepContext,
		build: Build
	): Promise<Build> {
		const job = await this.wait(context, build);
		const result = job?.resultMetadata?.buildImage;
		if (job?.status === JobStatus.COMPLETED && result) {
			return this.finish(build, {
				status: BuildStatus.COMPLETED,
				digest: `${BUILD_DIGEST_ALGORITHM}:${result.hash}`,
				sizeGiB: result.sizeGB,
			});
		}
		const failure = buildFailure(job);
		await this.finish(build, {
			status: BuildStatus.FAILED,
			errorMessage: errorMessage(failure),
		});
		throw failure;
	}

	private async wait(
		{ signal, interruption }: DeploymentStepContext,
		build: Build
	): Promise<Job | null> {
		const elapsedSeconds =
			(Date.now() - build.startedAt.getTime()) / MILLISECONDS_PER_SECOND;
		try {
			return await this.jobs.settle(build.machineJobId, {
				timeoutSeconds:
					Math.max(BUILD_TIMEOUT_SECONDS - elapsedSeconds, 0) +
					BUILD_GRACE_SECONDS,
				abandonReason: BUILD_ABANDONED_REASON,
				signal,
				interruption,
				assertNeeded: () => this.reservations.assertHeld(build.workloadId),
			});
		} catch (error) {
			if (!isDeploymentResumable(error, interruption)) {
				await this.finish(build, {
					status: signal.aborted ? BuildStatus.CANCELLED : BuildStatus.FAILED,
					errorMessage: errorMessage(error),
				});
			}
			throw error;
		}
	}

	private async finish(build: Build, outcome: BuildOutcome): Promise<Build> {
		await this.entityManager
			.fork()
			.nativeUpdate(
				Build,
				{ id: build.id, status: BuildStatus.RUNNING },
				{ ...outcome, finishedAt: new Date() }
			);
		try {
			await this.reservations.release(build.workloadId);
		} catch (error) {
			this.logger.warn(
				`Could not release builder ${build.workloadId} of build ${build.id}. The next maintenance run releases it: ${errorMessage(error)}`
			);
		}
		return Object.assign(build, outcome);
	}

	private builtImage(build: Build): BuiltImage {
		return {
			image: builtImageReference(build),
			registry: this.platformRegistry.internal(),
			revision: build.sourceRevision,
		};
	}
}

function buildFailure(job: Job | null): Error {
	const timedOut =
		!job || job.executionResult?.errorCode === JobErrorCode.BUILD_TIMED_OUT;
	if (timedOut) return BUILD_ERRORS.timedOut();
	return job.executionResult?.errorCode ===
		JobErrorCode.BUILD_SOURCE_UNAVAILABLE
		? BUILD_ERRORS.sourceUnavailable(job.errorMessage)
		: BUILD_ERRORS.failed(job.errorMessage);
}
