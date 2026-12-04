/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	create,
	type DescMessage,
	fromJsonString,
	type MessageShape,
	toJsonString,
} from '@bufbuild/protobuf';
import { Injectable, Logger } from '@nestjs/common';
import {
	BackupDetachedVolumePayloadSchema,
	BackupVolumesPayloadSchema,
	BenchmarkMachinePayloadSchema,
	BuildContextSchema,
	type BuildSnapshotPayload,
	BuildSnapshotPayloadSchema,
	type CreateBackupPayload,
	CreateBackupPayloadSchema,
	InspectSnapshotPayloadSchema,
	PublishSnapshotPayloadSchema,
	type Registry,
	RegistrySchema,
	ResizeVolumePayloadSchema,
	RestoreVolumePayloadSchema,
	SnapshotSandboxPayloadSchema,
} from '@snapflow/machine-proto';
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
	assertValidMachineJson,
	assertValidMachineMessage,
	encodeMachineMessage,
} from '../../machine/utils/proto/machine-message.util';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { VolumeBackupCredentialService } from '../../volume/services/volume-backup-credential.service';
import type { Job } from '../entities/job.entity';
import { JobType } from '../enums/job-type.enum';
import {
	type JobRegistrySources,
	jobRegistrySourcesSchema,
} from '../schemas/job-registry-sources.schema';

function encodeRegistryRefresh<Desc extends DescMessage>(
	schema: Desc,
	payload: MessageShape<Desc>,
	registries: readonly (Registry | undefined)[]
): string {
	for (const registry of registries) {
		if (registry) assertValidMachineMessage(RegistrySchema, registry);
	}
	return toJsonString(schema, payload);
}

type JobHydration = (
	job: Job,
	payload: string,
	sources: JobRegistrySources | undefined
) => Promise<string>;

@Injectable()
export class JobCredentialService {
	private readonly logger = new Logger(JobCredentialService.name);

	private readonly hydrations: ReadonlyMap<JobType, JobHydration> = new Map<
		JobType,
		JobHydration
	>([
		[JobType.CREATE_BACKUP, (...args) => this.createBackup(...args)],
		[JobType.BACKUP_VOLUMES, (_job, payload) => this.backupVolumes(payload)],
		[
			JobType.BACKUP_DETACHED_VOLUME,
			(_job, payload) => this.backupDetachedVolume(payload),
		],
		[JobType.BUILD_SNAPSHOT, (...args) => this.buildSnapshot(...args)],
		[JobType.PUBLISH_SNAPSHOT, (...args) => this.publishSnapshot(...args)],
		[
			JobType.INSPECT_SNAPSHOT_IN_REGISTRY,
			(...args) => this.inspectSnapshot(...args),
		],
		[JobType.SNAPSHOT_SANDBOX, (...args) => this.snapshotSandbox(...args)],
		[
			JobType.RESTORE_VOLUME,
			(job, payload) => this.restoreVolume(job, payload),
		],
		[
			JobType.RESIZE_VOLUME,
			async (_job, payload) =>
				assertValidMachineJson(ResizeVolumePayloadSchema, payload),
		],
		[
			JobType.BENCHMARK_MACHINE,
			async (_job, payload) =>
				assertValidMachineJson(BenchmarkMachinePayloadSchema, payload),
		],
	]);

	private readonly registryRefreshes: ReadonlyMap<JobType, JobHydration> =
		new Map<JobType, JobHydration>([
			[JobType.CREATE_BACKUP, (...args) => this.refreshBackupRegistry(...args)],
			[
				JobType.BUILD_SNAPSHOT,
				(...args) => this.refreshBuildRegistries(...args),
			],
			[JobType.PUBLISH_SNAPSHOT, (...args) => this.publishSnapshot(...args)],
			[JobType.SNAPSHOT_SANDBOX, (...args) => this.snapshotSandbox(...args)],
		]);

	constructor(
		private readonly registries: MachineRegistryCredentialService,
		private readonly objectStorage: ObjectStorageService,
		private readonly volumeBackups: VolumeBackupCredentialService
	) {}

	async hydrate(job: Job): Promise<string | null> {
		return this.apply(this.hydrations, job);
	}

	async refreshRegistries(job: Job): Promise<string | null> {
		return this.registryRefreshes.has(job.type)
			? this.apply(this.registryRefreshes, job)
			: null;
	}

	private async apply(
		hydrations: ReadonlyMap<JobType, JobHydration>,
		job: Job
	): Promise<string | null> {
		const hydration = hydrations.get(job.type);
		if (!job.payload || !hydration) return job.payload;
		return hydration(
			job,
			job.payload,
			job.registrySources
				? jobRegistrySourcesSchema.parse(job.registrySources)
				: undefined
		);
	}

	private async createBackup(
		job: Job,
		raw: string,
		sources: JobRegistrySources | undefined
	): Promise<string> {
		const payload = fromJsonString(CreateBackupPayloadSchema, raw);
		[payload.registry, payload.volumeBackups] = await Promise.all([
			this.backupRegistry(job, payload, sources),
			this.volumeBackups.backupRequests(payload.volumeBackups),
		]);
		return encodeMachineMessage(CreateBackupPayloadSchema, payload);
	}

	private async refreshBackupRegistry(
		job: Job,
		raw: string,
		sources: JobRegistrySources | undefined
	): Promise<string> {
		const payload = fromJsonString(CreateBackupPayloadSchema, raw);
		payload.registry = await this.backupRegistry(job, payload, sources);
		return encodeRegistryRefresh(CreateBackupPayloadSchema, payload, [
			payload.registry,
		]);
	}

	private backupRegistry(
		job: Job,
		payload: CreateBackupPayload,
		sources: JobRegistrySources | undefined
	): Promise<Registry | undefined> {
		return this.optionalRegistry(
			job,
			payload.registry,
			sources?.registry,
			[repositoryAccess(payload.snapshot, PUSH_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
	}

	private async backupVolumes(raw: string): Promise<string> {
		const payload = fromJsonString(BackupVolumesPayloadSchema, raw);
		payload.volumeBackups = await this.volumeBackups.backupRequests(
			payload.volumeBackups
		);
		return encodeMachineMessage(BackupVolumesPayloadSchema, payload);
	}

	private async backupDetachedVolume(raw: string): Promise<string> {
		const payload = fromJsonString(BackupDetachedVolumePayloadSchema, raw);
		if (!payload.volumeBackup) {
			throw new Error('The detached volume backup job has no backup request');
		}
		[payload.volumeBackup] = await this.volumeBackups.backupRequests([
			payload.volumeBackup,
		]);
		return encodeMachineMessage(BackupDetachedVolumePayloadSchema, payload);
	}

	private async buildSnapshot(
		job: Job,
		raw: string,
		sources: JobRegistrySources | undefined
	): Promise<string> {
		const payload = fromJsonString(BuildSnapshotPayloadSchema, raw);
		const [contexts, buildLog, sourceRegistries, [registry, cacheRegistry]] =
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
				this.buildRegistries(job, payload, sources),
			]);
		payload.contexts = contexts.map((context) =>
			create(BuildContextSchema, context)
		);
		payload.buildLogUploadUrl = buildLog.uploadUrl;
		payload.sourceRegistries = sourceRegistries;
		payload.registry = registry;
		payload.cacheRegistry = cacheRegistry;
		return encodeMachineMessage(BuildSnapshotPayloadSchema, payload);
	}

	private async refreshBuildRegistries(
		job: Job,
		raw: string,
		sources: JobRegistrySources | undefined
	): Promise<string> {
		const payload = fromJsonString(BuildSnapshotPayloadSchema, raw);
		[payload.registry, payload.cacheRegistry] = await this.buildRegistries(
			job,
			payload,
			sources
		);
		return encodeRegistryRefresh(BuildSnapshotPayloadSchema, payload, [
			payload.registry,
			payload.cacheRegistry,
		]);
	}

	private buildRegistries(
		job: Job,
		payload: BuildSnapshotPayload,
		sources: JobRegistrySources | undefined
	): Promise<[Registry | undefined, Registry | undefined]> {
		return Promise.all([
			this.optionalRegistry(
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
			),
			this.optionalRegistry(
				job,
				payload.cacheRegistry,
				sources?.cacheRegistry,
				[
					namespaceAccess(payload.cacheRegistry?.project ?? '', PUSH_ACTIONS),
					namespaceAccess(REGISTRY_REPOSITORY.MIRROR_NAMESPACE, PULL_ACTIONS),
				],
				REGISTRY_TOKEN.PUSH_TTL_SECONDS
			),
		]);
	}

	private async publishSnapshot(
		job: Job,
		raw: string,
		sources: JobRegistrySources | undefined
	): Promise<string> {
		const payload = fromJsonString(PublishSnapshotPayloadSchema, raw);
		[payload.sourceRegistry, payload.destinationRegistry] = await Promise.all([
			this.optionalRegistry(
				job,
				payload.sourceRegistry,
				sources?.sourceRegistry,
				[repositoryAccess(payload.sourceRef, PULL_ACTIONS)],
				REGISTRY_TOKEN.PUSH_TTL_SECONDS
			),
			this.optionalRegistry(
				job,
				payload.destinationRegistry,
				sources?.destinationRegistry,
				[repositoryAccess(payload.destinationRef, PUSH_ACTIONS)],
				REGISTRY_TOKEN.PUSH_TTL_SECONDS
			),
		]);
		return encodeMachineMessage(PublishSnapshotPayloadSchema, payload);
	}

	private async inspectSnapshot(
		job: Job,
		raw: string,
		sources: JobRegistrySources | undefined
	): Promise<string> {
		const payload = fromJsonString(InspectSnapshotPayloadSchema, raw);
		payload.registry = await this.optionalRegistry(
			job,
			payload.registry,
			sources?.registry,
			[repositoryAccess(payload.snapshot, PULL_ACTIONS)],
			REGISTRY_TOKEN.PULL_TTL_SECONDS
		);
		return encodeMachineMessage(InspectSnapshotPayloadSchema, payload);
	}

	private async snapshotSandbox(
		job: Job,
		raw: string,
		sources: JobRegistrySources | undefined
	): Promise<string> {
		const payload = fromJsonString(SnapshotSandboxPayloadSchema, raw);
		payload.registry = await this.optionalRegistry(
			job,
			payload.registry,
			sources?.registry,
			[repositoryAccess(payload.reference, PUSH_ACTIONS)],
			REGISTRY_TOKEN.PUSH_TTL_SECONDS
		);
		return encodeMachineMessage(SnapshotSandboxPayloadSchema, payload);
	}

	private async restoreVolume(job: Job, raw: string): Promise<string> {
		const payload = fromJsonString(RestoreVolumePayloadSchema, raw);
		payload.backup = await this.volumeBackups.restoreBackup(
			job.resourceId,
			payload.backup
		);
		return encodeMachineMessage(RestoreVolumePayloadSchema, payload);
	}

	private async optionalRegistry(
		job: Job,
		registry: Registry | undefined,
		registryId: string | null | undefined,
		access: readonly RegistryAccess[],
		ttlSeconds: number
	): Promise<Registry | undefined> {
		return registry
			? this.registries.authorize(
					job.machineId,
					registry,
					registryId,
					access,
					ttlSeconds
				)
			: undefined;
	}

	private async sourceRegistries(
		job: Job,
		registries: readonly Registry[],
		registryIds: readonly (string | null)[] | undefined
	): Promise<Registry[]> {
		const settled = await Promise.allSettled(
			registries.map((registry, index) =>
				this.registries.authorize(
					job.machineId,
					registry,
					registryIds?.[index],
					[namespaceAccess(registry.project ?? '', PULL_ACTIONS)],
					REGISTRY_TOKEN.PUSH_TTL_SECONDS
				)
			)
		);
		return settled.flatMap((result, index) => {
			if (result.status === 'fulfilled') return [result.value];
			this.logger.warn(
				`Skipping source registry ${registries[index].url} for build job ${job.id}: ${errorMessage(result.reason)}`
			);
			return [];
		});
	}
}
