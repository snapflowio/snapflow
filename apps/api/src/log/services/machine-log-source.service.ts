/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { Build } from '../../build/entities/build.entity';
import { apiError } from '../../common/utils/error/api-error.util';
import { addSeconds } from '../../common/utils/time.util';
import { Deployment } from '../../deployment/entities/deployment.entity';
import { DeploymentCommand } from '../../deployment/entities/deployment-command.entity';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Job } from '../../machine-job/entities/job.entity';
import { LOGGED_JOB_TYPES } from '../../machine-job/enums/job-type.enum';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadPlacement } from '../../workload/entities/workload-placement.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { MACHINE_LOG_LIMITS } from '../constants/log.constants';
import type { LogChunkRange } from '../dto/machine-log-chunk.dto';
import { LogErrorCode } from '../enums/log-error-code.enum';
import type {
	AuthorizedLogSource,
	OrganizationLogSource,
} from '../types/log-source.types';

interface LogUploader {
	machineId: string;
	endedSince: Date;
}

@Injectable()
export class MachineLogSourceService {
	constructor(private readonly entityManager: EntityManager) {}

	async authorize(
		machineId: string,
		ranges: readonly LogChunkRange[]
	): Promise<AuthorizedLogSource[]> {
		const manager = this.entityManager.fork();
		const uploader: LogUploader = {
			machineId,
			endedSince: addSeconds(
				await databaseNow(manager),
				-MACHINE_LOG_LIMITS.UPLOAD_PERIOD_HOURS * SECONDS_PER_HOUR
			),
		};
		const authorized = new Map<string, AuthorizedLogSource>();
		const sources: AuthorizedLogSource[] = [];
		for (const range of ranges) {
			const key = sourceKey(range);
			const source =
				authorized.get(key) ??
				(await this.authorizeRange(manager, uploader, range));
			authorized.set(key, source);
			sources.push(source);
		}
		return sources;
	}

	private async authorizeRange(
		manager: EntityManager,
		uploader: LogUploader,
		range: LogChunkRange
	): Promise<AuthorizedLogSource> {
		const source =
			range.sourceKind === LogSourceKind.WORKLOAD
				? await this.workloadSource(manager, uploader, range)
				: await this.buildSource(manager, uploader, range.sourceId);
		if (!source) {
			throw new ConflictException(
				apiError(
					LogErrorCode.SOURCE_NOT_ASSIGNED,
					`The ${range.sourceKind} ${range.sourceId} is not assigned to this machine, or left it more than ${MACHINE_LOG_LIMITS.UPLOAD_PERIOD_HOURS} hours ago. Drop its spooled logs.`
				)
			);
		}
		return source;
	}

	private async workloadSource(
		manager: EntityManager,
		{ machineId, endedSince }: LogUploader,
		range: LogChunkRange
	): Promise<AuthorizedLogSource | null> {
		if (range.assignmentGeneration === undefined) return null;
		const placement = await manager.findOne(WorkloadPlacement, {
			workloadId: range.sourceId,
			machineId,
			assignmentGeneration: range.assignmentGeneration,
			$or: [{ releasedAt: null }, { releasedAt: { $gte: endedSince } }],
		});
		const workload = placement
			? await manager.findOne(
					Workload,
					{ id: range.sourceId },
					{ fields: ['organizationId', 'ownerKind', 'ownerId'] }
				)
			: null;
		return workload
			? {
					kind: LogSourceKind.WORKLOAD,
					id: range.sourceId,
					organizationId: workload.organizationId,
					...workloadOwner(workload),
				}
			: null;
	}

	private async buildSource(
		manager: EntityManager,
		{ machineId, endedSince }: LogUploader,
		jobId: string
	): Promise<AuthorizedLogSource | null> {
		const job = await manager.findOne(
			Job,
			{
				id: jobId,
				machineId,
				type: { $in: [...LOGGED_JOB_TYPES] },
				$or: [{ completedAt: null }, { completedAt: { $gte: endedSince } }],
			},
			{ fields: ['id'] }
		);
		if (!job) return null;
		const command = await manager.findOne(
			DeploymentCommand,
			{ machineJobId: job.id },
			{ fields: ['deploymentId'] }
		);
		const run =
			command ??
			(await manager.findOne(
				Build,
				{ machineJobId: job.id },
				{ fields: ['deploymentId'] }
			));
		const deployment = await manager.findOne(
			Deployment,
			run?.deploymentId ? { id: run.deploymentId } : { machineJobId: job.id },
			{ fields: ['id', 'organizationId'] }
		);
		return deployment
			? {
					kind: LogSourceKind.DEPLOYMENT,
					id: deployment.id,
					organizationId: deployment.organizationId,
				}
			: { kind: LogSourceKind.BUILD, id: job.id, organizationId: null };
	}
}

function workloadOwner({
	ownerKind,
	ownerId,
}: Pick<Workload, 'ownerKind' | 'ownerId'>): Pick<
	OrganizationLogSource,
	'serviceId' | 'sandboxId'
> {
	switch (ownerKind) {
		case WorkloadOwnerKind.SERVICE:
			return { serviceId: ownerId };
		case WorkloadOwnerKind.SANDBOX:
			return { sandboxId: ownerId };
		default:
			return {};
	}
}

function sourceKey({
	sourceKind,
	sourceId,
	assignmentGeneration,
}: LogChunkRange): string {
	return `${sourceKind}:${sourceId}:${assignmentGeneration}`;
}
