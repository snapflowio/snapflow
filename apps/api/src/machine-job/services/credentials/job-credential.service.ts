/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import {
	type JobPayload,
	jobPayloadSchema,
} from '../../../machine/dto/contract/job-payload.dto';
import {
	type JobRegistries,
	jobRegistriesSchema,
} from '../../../machine/dto/contract/registry.dto';
import {
	type JobTransfers,
	jobTransfersSchema,
} from '../../../machine/dto/contract/volume-job-payload.dto';
import type { Job } from '../../entities/job.entity';
import { JobType } from '../../enums/job-type.enum';
import type { JobRegistrySources } from '../../schemas/job-registry-sources.schema';
import type { StoredJobPayload } from '../../types/stored-job-payload.types';
import {
	jobRegistrySources,
	storedJobMember as member,
} from '../../utils/stored-job-member.util';
import { JobCommandCipher } from '../job-command-cipher.service';
import { JobObjectStoreService } from '../job-object-store.service';
import { JobBuildCredentialService } from './job-build-credential.service';
import { JobRegistryCredentialService } from './job-registry-credential.service';
import { JobSnapshotCredentialService } from './job-snapshot-credential.service';
import { JobVolumeCredentialService } from './job-volume-credential.service';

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

type TransferRenewal = (
	job: Job,
	payload: StoredJobPayload
) => Promise<JobTransfers>;

@Injectable()
export class JobCredentialService {
	private readonly hydrations: ReadonlyMap<JobType, JobHydration> = new Map<
		JobType,
		JobHydration
	>([
		[
			JobType.CREATE_WORKLOAD_BACKUP,
			(job, payload, sources) =>
				this.volumes.createWorkloadBackup(
					job,
					member(job, payload, 'createWorkloadBackup'),
					sources
				),
		],
		[
			JobType.BACKUP_VOLUMES,
			(job, payload) =>
				this.volumes.backupVolumes(member(job, payload, 'backupVolumes')),
		],
		[
			JobType.BACKUP_DETACHED_VOLUME,
			(job, payload) =>
				this.volumes.backupDetachedVolume(
					member(job, payload, 'backupDetachedVolume')
				),
		],
		[
			JobType.BUILD_IMAGE,
			(job, payload, sources) =>
				this.builds.buildImage(
					job,
					member(job, payload, 'buildImage'),
					sources
				),
		],
		[
			JobType.PREPARE_COMPOSE,
			(job, payload, sources) =>
				this.builds.prepareCompose(
					job,
					member(job, payload, 'prepareCompose'),
					sources
				),
		],
		[
			JobType.PUBLISH_SNAPSHOT,
			(job, payload, sources) =>
				this.snapshots.publishSnapshot(
					job,
					member(job, payload, 'publishSnapshot'),
					sources
				),
		],
		[
			JobType.INSPECT_SNAPSHOT_IN_REGISTRY,
			(job, payload, sources) =>
				this.snapshots.inspectSnapshot(
					job,
					member(job, payload, 'inspectSnapshot'),
					sources
				),
		],
		[
			JobType.SNAPSHOT_WORKLOAD,
			(job, payload, sources) =>
				this.snapshots.snapshotWorkload(
					job,
					member(job, payload, 'snapshotWorkload'),
					sources
				),
		],
		[
			JobType.RESTORE_VOLUME,
			(job, payload) =>
				this.volumes.restoreVolume(job, member(job, payload, 'restoreVolume')),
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
		[
			JobType.RESTART_CONTAINER,
			async (job, payload) => ({
				restartContainer: member(job, payload, 'restartContainer'),
			}),
		],
		[
			JobType.RUN_COMMAND,
			async (job, payload) => {
				const run = member(job, payload, 'runCommand');
				return {
					runCommand: {
						...run,
						command: this.commands.open(job.resourceId, run.command),
					},
				};
			},
		],
		[
			JobType.EXEC_TO_OBJECT,
			async (job, payload) => {
				const exec = member(job, payload, 'execToObject');
				return {
					execToObject: {
						...exec,
						command: this.commands.open(job.resourceId, exec.command),
					},
				};
			},
		],
		[
			JobType.EXEC_FROM_OBJECT,
			async (job, payload) => {
				const { object, ...exec } = member(job, payload, 'execFromObject');
				return {
					execFromObject: {
						...exec,
						command: this.commands.open(job.resourceId, exec.command),
						download: await this.objects.download(object),
					},
				};
			},
		],
		[
			JobType.ARCHIVE_TO_OBJECT,
			async (job, payload) => ({
				archiveToObject: member(job, payload, 'archiveToObject'),
			}),
		],
		[
			JobType.EXTRACT_FROM_OBJECT,
			async (job, payload) => {
				const { object, ...extract } = member(
					job,
					payload,
					'extractFromObject'
				);
				return {
					extractFromObject: {
						...extract,
						download: await this.objects.download(object),
					},
				};
			},
		],
	]);

	private readonly registryRefreshes: ReadonlyMap<JobType, RegistryRefresh> =
		new Map<JobType, RegistryRefresh>([
			[
				JobType.CREATE_WORKLOAD_BACKUP,
				async (job, payload, sources) => ({
					target: await this.registries.createWorkloadBackup(
						job,
						member(job, payload, 'createWorkloadBackup'),
						sources
					),
				}),
			],
			[
				JobType.BUILD_IMAGE,
				async (job, payload, sources) => {
					const build = member(job, payload, 'buildImage');
					const [target, mirror] = await Promise.all([
						this.registries.buildTarget(job, build, sources),
						this.registries.buildMirror(job, build, sources),
					]);
					return { target, mirror };
				},
			],
			[
				JobType.PREPARE_COMPOSE,
				async (job, payload, sources) => {
					const compose = member(job, payload, 'prepareCompose');
					const [target, mirror] = await Promise.all([
						this.registries.filesImage(job, compose, sources),
						this.registries.buildMirror(job, compose, sources),
					]);
					return { target, mirror };
				},
			],
			[
				JobType.PUBLISH_SNAPSHOT,
				async (job, payload, sources) => {
					const publish = member(job, payload, 'publishSnapshot');
					const [source, destination] = await Promise.all([
						this.registries.publishSource(job, publish, sources),
						this.registries.publishDestination(job, publish, sources),
					]);
					return { source, destination };
				},
			],
			[
				JobType.SNAPSHOT_WORKLOAD,
				async (job, payload, sources) => ({
					target: await this.registries.snapshotWorkload(
						job,
						member(job, payload, 'snapshotWorkload'),
						sources
					),
				}),
			],
		]);

	private readonly transferRenewals: ReadonlyMap<JobType, TransferRenewal> =
		new Map<JobType, TransferRenewal>([
			[
				JobType.CREATE_WORKLOAD_BACKUP,
				(job, payload) =>
					this.volumes.renewedBackups(
						member(job, payload, 'createWorkloadBackup').volumeBackups
					),
			],
			[
				JobType.BACKUP_VOLUMES,
				(job, payload) =>
					this.volumes.renewedBackups(
						member(job, payload, 'backupVolumes').volumeBackups
					),
			],
			[
				JobType.BACKUP_DETACHED_VOLUME,
				(job, payload) =>
					this.volumes.renewedBackups([
						member(job, payload, 'backupDetachedVolume').volumeBackup,
					]),
			],
			[
				JobType.RESTORE_VOLUME,
				(job, payload) =>
					this.volumes.renewedRestore(
						job,
						member(job, payload, 'restoreVolume')
					),
			],
		]);

	constructor(
		private readonly registries: JobRegistryCredentialService,
		private readonly builds: JobBuildCredentialService,
		private readonly snapshots: JobSnapshotCredentialService,
		private readonly volumes: JobVolumeCredentialService,
		private readonly commands: JobCommandCipher,
		private readonly objects: JobObjectStoreService
	) {}

	async hydrate(job: Job): Promise<JobPayload | undefined> {
		if (!job.payload) return undefined;
		const hydration = this.hydrations.get(job.type);
		if (!hydration) {
			throw new Error(`The ${job.type} job ${job.id} carries no payload`);
		}
		return hydration(job, job.payload, jobRegistrySources(job)).then(
			(payload) => jobPayloadSchema.parse(payload)
		);
	}

	async refreshRegistries(job: Job): Promise<JobRegistries | undefined> {
		const refresh = this.registryRefreshes.get(job.type);
		if (!job.payload || !refresh) return undefined;
		return refresh(job, job.payload, jobRegistrySources(job)).then(
			(registries) => jobRegistriesSchema.parse(registries)
		);
	}

	async renewTransfers(job: Job): Promise<JobTransfers | undefined> {
		const renewal = this.transferRenewals.get(job.type);
		if (!job.payload || !renewal) return undefined;
		return renewal(job, job.payload).then((transfers) =>
			jobTransfersSchema.parse(transfers)
		);
	}
}
