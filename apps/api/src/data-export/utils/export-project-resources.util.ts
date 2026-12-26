/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Deployment } from '../../deployment/entities/deployment.entity';
import { Domain } from '../../domain/entities/domain.entity';
import { Environment } from '../../environment/entities/environment.entity';
import { PreviewDeployment } from '../../preview-deployment/entities/preview-deployment.entity';
import { Project } from '../../project/entities/project.entity';
import { Schedule } from '../../schedule/entities/schedule.entity';
import { Service } from '../../service/entities/service.entity';
import { ServiceBackup } from '../../service-backup/entities/service-backup.entity';
import { Snapshot } from '../../snapshot/entities/snapshot.entity';
import { Volume } from '../../volume/entities/volume.entity';
import { VolumeArchive } from '../../volume-archive/entities/volume-archive.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { CREATED_ORDER } from '../constants/data-export.constants';
import { exportRowsInPages } from './export-rows.util';

export function exportProjectResources(
	manager: EntityManager,
	organizationId: string
) {
	const where = { organizationId };
	return {
		projects: exportRowsInPages(
			manager,
			Project,
			where,
			['id', 'name', 'description', 'createdAt', 'updatedAt'],
			CREATED_ORDER
		),
		environments: exportRowsInPages(
			manager,
			Environment,
			where,
			['id', 'projectId', 'name', 'description', 'createdAt', 'updatedAt'],
			CREATED_ORDER
		),
		services: exportRowsInPages(
			manager,
			Service,
			where,
			[
				'id',
				'environmentId',
				'kind',
				'name',
				'appName',
				'description',
				'status',
				'cpu',
				'cpuClass',
				'memoryGiB',
				'diskGiB',
				'replicas',
				'createdAt',
				'updatedAt',
			],
			CREATED_ORDER
		),
		domains: exportRowsInPages(
			manager,
			Domain,
			where,
			[
				'id',
				'ownerKind',
				'serviceId',
				'previewDeploymentId',
				'sandboxId',
				'host',
				'path',
				'port',
				'https',
				'enabled',
				'createdAt',
			],
			CREATED_ORDER
		),
		schedules: exportRowsInPages(
			manager,
			Schedule,
			where,
			[
				'id',
				'serviceId',
				'name',
				'description',
				'cronExpression',
				'timezone',
				'serviceName',
				'shell',
				'command',
				'timeoutSeconds',
				'enabled',
				'createdAt',
				'updatedAt',
			],
			CREATED_ORDER
		),
		backups: exportRowsInPages(
			manager,
			ServiceBackup,
			where,
			[
				'id',
				'serviceId',
				'destinationId',
				'engine',
				'databaseName',
				'cronExpression',
				'timezone',
				'prefix',
				'keepLatestCount',
				'maximumAgeDays',
				'maximumTotalSizeGiB',
				'missingAlertDays',
				'enabled',
				'lastSucceededAt',
				'createdAt',
				'updatedAt',
			],
			CREATED_ORDER
		),
		sandboxes: exportRowsInPages(
			manager,
			Workload,
			{ ...where, ownerKind: WorkloadOwnerKind.SANDBOX },
			['id', 'name', 'state', 'snapshot', 'sourceImage', 'createdAt'],
			CREATED_ORDER
		),
		snapshots: exportRowsInPages(
			manager,
			Snapshot,
			where,
			['id', 'name', 'imageName', 'state', 'createdAt'],
			CREATED_ORDER
		),
		volumes: exportRowsInPages(
			manager,
			Volume,
			where,
			['id', 'name', 'sizeGiB', 'state', 'createdAt'],
			CREATED_ORDER
		),
		volumeBackups: exportRowsInPages(
			manager,
			VolumeArchive,
			where,
			[
				'id',
				'serviceId',
				'destinationId',
				'name',
				'volumeName',
				'turnOff',
				'cronExpression',
				'timezone',
				'prefix',
				'keepLatestCount',
				'maximumAgeDays',
				'maximumTotalSizeGiB',
				'missingAlertDays',
				'enabled',
				'lastSucceededAt',
				'createdAt',
				'updatedAt',
			],
			CREATED_ORDER
		),
		deployments: exportRowsInPages(
			manager,
			Deployment,
			where,
			[
				'id',
				'kind',
				'ownerKind',
				'serviceId',
				'previewDeploymentId',
				'serviceBackupId',
				'volumeArchiveId',
				'scheduleId',
				'trigger',
				'triggeredBy',
				'sourceCommit',
				'title',
				'description',
				'status',
				'errorMessage',
				'startedAt',
				'finishedAt',
				'createdAt',
			],
			CREATED_ORDER
		),
		previewDeployments: exportRowsInPages(
			manager,
			PreviewDeployment,
			where,
			[
				'id',
				'serviceId',
				'appName',
				'status',
				'repository',
				'branch',
				'commit',
				'pullRequestNumber',
				'pullRequestTitle',
				'pullRequestUrl',
				'pullRequestAuthor',
				'createdAt',
				'updatedAt',
			],
			CREATED_ORDER
		),
	};
}
