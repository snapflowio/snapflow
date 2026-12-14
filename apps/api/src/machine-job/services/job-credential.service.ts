/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable, Logger } from '@nestjs/common';
import { errorMessage } from '../../common/utils/error/error.util';
import {
	PULL_ACTIONS,
	PUSH_ACTIONS,
	REGISTRY_REPOSITORY,
	REGISTRY_TOKEN,
} from '../../docker-registry/constants/registry-token.constants';
import { MachineRegistryCredentialService } from '../../docker-registry/services/access/machine-registry-credential.service';
import { registryRepositoryPrefix } from '../../docker-registry/utils/docker-registry-url.util';
import {
	namespaceAccess,
	type RegistryAccess,
	repositoryAccess,
} from '../../docker-registry/utils/registry-token-scope.util';
import {
	type JobPayload,
	jobPayloadSchema,
} from '../../machine/dto/contract/job-payload.dto';
import {
	type JobRegistries,
	jobRegistriesSchema,
	type Registry,
} from '../../machine/dto/contract/registry.dto';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { VolumeBackupCredentialService } from '../../volume/services/volume-backup-credential.service';
import type { Job } from '../entities/job.entity';
import { JobType } from '../enums/job-type.enum';
import {
	type JobRegistrySources,
	jobRegistrySourcesSchema,
} from '../schemas/job-registry-sources.schema';
import type { StoredJobPayload } from '../types/stored-job-payload.types';
import { rejectTransient } from '../utils/transient-error.util';

type JobHydration = (
	job: Job,
	payload: StoredJobPayload,
	sources: JobRegistrySources | undefined
) => Promise<JobPayload>;

type RegistryRefresh = (
	job: Job,
	payload: StoredJobPayload,
	sources: JobRegistrySources | undefined
) => Promise<JobRegistries>;

type StoredMember<Kind extends keyof StoredJobPayload> = NonNullable<
	StoredJobPayload[Kind]
>;

function registrySources(job: Job): JobRegistrySources | undefined {
	return job.registrySources
		? jobRegistrySourcesSchema.parse(job.registrySources)
		: undefined;
}

function member<Kind extends keyof StoredJobPayload>(
	job: Job,
	payload: StoredJobPayload,
	kind: Kind
): StoredMember<Kind> {
	const value = payload[kind];
	if (value === undefined) {
		throw new Error(`The ${job.type} job ${job.id} has no ${kind} payload`);
	}
	return value;
}

@Injectable()
export class JobCredentialService {
	private readonly logger = new Logger(JobCredentialService.name);

	private readonly hydrations: ReadonlyMap<JobType, JobHydration> = new Map<
		JobType,
		JobHydration
	>([
		[
			JobType.CREATE_BACKUP,
			(job, payload, sources) =>
				this.createBackup(job, member(job, payload, 'createBackup'), sources),
		],
		[
			JobType.BACKUP_VOLUMES,
			(job, payload) =>
				this.backupVolumes(member(job, payload, 'backupVolumes')),
		],
		[
			JobType.BACKUP_DETACHED_VOLUME,
			(job, payload) =>
				this.backupDetachedVolume(member(job, payload, 'backupDetachedVolume')),
		],
		[
			JobType.BUILD_SNAPSHOT,
			(job, payload, sources) =>
				this.buildSnapshot(job, member(job, payload, 'buildSnapshot'), sources),
		],
		[
			JobType.PUBLISH_SNAPSHOT,
			(job, payload, sources) =>
				this.publishSnapshot(
					job,
					member(job, payload, 'publishSnapshot'),
					sources
				),
		],
		[
			JobType.INSPECT_SNAPSHOT_IN_REGISTRY,
			(job, payload, sources) =>
				this.inspectSnapshot(
					job,
					member(job, payload, 'inspectSnapshot'),
					sources
				),
		],
		[
			JobType.SNAPSHOT_SANDBOX,
			(job, payload, sources) =>
				this.snapshotSandbox(
					job,
					member(job, payload, 'snapshotSandbox'),
					sources
				),
		],
		[
			JobType.RESTORE_VOLUME,
			(job, payload) =>
				this.restoreVolume(job, member(job, payload, 'restoreVolume')),
		],
		[
			JobType.RESIZE_VOLUME,
			async (job, payload) => ({
				resizeVolume: member(job, payload, 'resizeVolume'),
			}),
		],
		[
			JobType.QUALIFY_MACHINE,
			async (job, payload) => ({
				qualifyMachine: member(job, payload, 'qualifyMachine'),
			}),
		],
		[
			JobType.BENCHMARK_MACHINE,
			async (job, payload) => ({
				benchmarkMachine: member(job, payload, 'benchmarkMachine'),
			}),
		],
	]);

	private readonly registryRefreshes: ReadonlyMap<JobType, RegistryRefresh> =
		new Map<JobType, RegistryRefresh>([
			[
				JobType.CREATE_BACKUP,
				async (job, payload, sources) => ({
					target: await this.createBackupRegistry(
						job,
						member(job, payload, 'createBackup'),
						sources
					),
				}),
			],
			[
				JobType.BUILD_SNAPSHOT,
				async (job, payload, sources) => {
					const build = member(job, payload, 'buildSnapshot');
					const [target, cache] = await Promise.all([
						this.buildTargetRegistry(job, build, sources),
						this.buildCacheRegistry(job, build, sources),
					]);
					return { target, cache };
				},
			],
			[
				JobType.PUBLISH_SNAPSHOT,
				async (job, payload, sources) => {
					const publish = member(job, payload, 'publishSnapshot');
					const [source, destination] = await Promise.all([
						this.publishSourceRegistry(job, publish, sources),
						this.publishDestinationRegistry(job, publish, sources),
					]);
					return { source, destination };
				},
			],
			[
				JobType.SNAPSHOT_SANDBOX,
				async (job, payload, sources) => ({
					target: await this.snapshotSandboxRegistry(
						job,
						member(job, payload, 'snapshotSandbox'),
						sources
					),
				}),
			],
		]);

	constructor(
		private readonly registries: MachineRegistryCredentialService,
		private readonly objectStorage: ObjectStorageService,
		private readonly volumeBackups: VolumeBackupCredentialService
	) {}

	async hydrate(job: Job): Promise<JobPayload | undefined> {
		if (!job.payload) return undefined;
		const hydration = this.hydrations.get(job.type);
		if (!hydration) {
			throw new Error(`The ${job.type} job ${job.id} carries no payload`);
		}
		return hydration(job, job.payload, registrySources(job)).then((payload) =>
			jobPayloadSchema.parse(payload)
		);
	}

	async refreshRegistries(job: Job): Promise<JobRegistries | undefined> {
		const refresh = this.registryRefreshes.get(job.type);
		if (!job.payload || !refresh) return undefined;
		return refresh(job, job.payload, registrySources(job)).then((registries) =>
			jobRegistriesSchema.parse(registries)
		);
	}

	private async createBackup(
		job: Job,
		payload: StoredMember<'createBackup'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		const [registry, volumeBackups] = await Promise.all([
			this.createBackupRegistry(job, payload, sources),
			this.volumeBackups.backupRequests(payload.volumeBackups),
		]);
		return { createBackup: { ...payload, registry, volumeBackups } };
	}

	private createBackupRegistry(
		job: Job,
		payload: StoredMember<'createBackup'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			payload.registry,
			sources?.registry,
			[repositoryAccess(payload.snapshot, PUSH_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	private async backupVolumes(
		payload: StoredMember<'backupVolumes'>
	): Promise<JobPayload> {
		return {
			backupVolumes: {
				...payload,
				volumeBackups: await this.volumeBackups.backupRequests(
					payload.volumeBackups
				),
			},
		};
	}

	private async backupDetachedVolume(
		payload: StoredMember<'backupDetachedVolume'>
	): Promise<JobPayload> {
		const [volumeBackup] = await this.volumeBackups.backupRequests([
			payload.volumeBackup,
		]);
		return { backupDetachedVolume: { volumeBackup } };
	}

	private async buildSnapshot(
		job: Job,
		payload: StoredMember<'buildSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		const [contexts, buildLog, sourceRegistries, registry, cacheRegistry] =
			await Promise.all([
				this.objectStorage.getBuildContextDownloads(
					payload.ownerId,
					payload.contexts.map(({ hash }) => hash)
				),
				this.objectStorage.createBuildLogUpload(
					payload.ownerId,
					payload.snapshot
				),
				this.sourceRegistries(
					job,
					payload.sourceRegistries,
					sources?.sourceRegistries
				),
				this.buildTargetRegistry(job, payload, sources),
				this.buildCacheRegistry(job, payload, sources),
			]);
		return {
			buildSnapshot: {
				...payload,
				contexts,
				buildLogUploadUrl: buildLog.uploadUrl,
				sourceRegistries,
				registry,
				cacheRegistry,
			},
		};
	}

	private buildTargetRegistry(
		job: Job,
		payload: StoredMember<'buildSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry | undefined> {
		return this.optionalRegistry(
			job,
			payload.registry,
			sources?.registry,
			payload.registry
				? [
						repositoryAccess(
							`${registryRepositoryPrefix({
								url: payload.registry.url,
								project: payload.registry.project ?? '',
							})}/${payload.snapshot}`,
							PUSH_ACTIONS
						),
					]
				: [],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	private buildCacheRegistry(
		job: Job,
		payload: StoredMember<'buildSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			payload.cacheRegistry,
			sources?.cacheRegistry,
			[
				namespaceAccess(payload.cacheRegistry.project ?? '', PUSH_ACTIONS),
				namespaceAccess(REGISTRY_REPOSITORY.MIRROR_NAMESPACE, PULL_ACTIONS),
			],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	private async publishSnapshot(
		job: Job,
		payload: StoredMember<'publishSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		const [sourceRegistry, destinationRegistry] = await Promise.all([
			this.publishSourceRegistry(job, payload, sources),
			this.publishDestinationRegistry(job, payload, sources),
		]);
		return {
			publishSnapshot: { ...payload, sourceRegistry, destinationRegistry },
		};
	}

	private publishSourceRegistry(
		job: Job,
		payload: StoredMember<'publishSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry | undefined> {
		return this.optionalRegistry(
			job,
			payload.sourceRegistry,
			sources?.sourceRegistry,
			[repositoryAccess(payload.sourceRef, PULL_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	private publishDestinationRegistry(
		job: Job,
		payload: StoredMember<'publishSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			payload.destinationRegistry,
			sources?.destinationRegistry,
			[repositoryAccess(payload.destinationRef, PUSH_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	private async inspectSnapshot(
		job: Job,
		payload: StoredMember<'inspectSnapshot'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		return {
			inspectSnapshot: {
				...payload,
				registry: await this.optionalRegistry(
					job,
					payload.registry,
					sources?.registry,
					[repositoryAccess(payload.snapshot, PULL_ACTIONS)],
					REGISTRY_TOKEN.PULL_TTL_SECONDS
				),
			},
		};
	}

	private async snapshotSandbox(
		job: Job,
		payload: StoredMember<'snapshotSandbox'>,
		sources: JobRegistrySources | undefined
	): Promise<JobPayload> {
		return {
			snapshotSandbox: {
				...payload,
				registry: await this.snapshotSandboxRegistry(job, payload, sources),
			},
		};
	}

	private snapshotSandboxRegistry(
		job: Job,
		payload: StoredMember<'snapshotSandbox'>,
		sources: JobRegistrySources | undefined
	): Promise<Registry> {
		return this.registry(
			job,
			payload.registry,
			sources?.registry,
			[repositoryAccess(payload.reference, PUSH_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	private async restoreVolume(
		job: Job,
		payload: StoredMember<'restoreVolume'>
	): Promise<JobPayload> {
		return {
			restoreVolume: {
				...payload,
				backup: await this.volumeBackups.restoreBackup(
					job.resourceId,
					payload.backup
				),
			},
		};
	}

	private registry(
		job: Job,
		registry: Registry,
		registryId: string | null | undefined,
		access: readonly RegistryAccess[],
		ttlSeconds: number
	): Promise<Registry> {
		return this.registries.authorize(
			job.machineId,
			registry,
			registryId,
			access,
			ttlSeconds
		);
	}

	private async optionalRegistry(
		job: Job,
		registry: Registry | undefined,
		registryId: string | null | undefined,
		access: readonly RegistryAccess[],
		ttlSeconds: number
	): Promise<Registry | undefined> {
		return registry
			? this.registry(job, registry, registryId, access, ttlSeconds)
			: undefined;
	}

	private async sourceRegistries(
		job: Job,
		registries: readonly Registry[],
		registryIds: readonly (string | null)[] | undefined
	): Promise<Registry[]> {
		const settled = await Promise.allSettled(
			registries.map((registry, index) =>
				this.registry(
					job,
					registry,
					registryIds?.[index],
					[namespaceAccess(registry.project ?? '', PULL_ACTIONS)],
					REGISTRY_TOKEN.PUSH_TTL_SECONDS
				)
			)
		);
		rejectTransient(settled);
		return settled.flatMap((result, index) => {
			if (result.status === 'fulfilled') return [result.value];
			this.logger.warn(
				`Skipping source registry ${registries[index].url} for build job ${job.id}: ${errorMessage(result.reason)}`
			);
			return [];
		});
	}
}
