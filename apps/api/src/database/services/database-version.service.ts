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
import type { DeploymentStepContext } from '../../deployment/types/deployment-handler.types';
import type { Registry } from '../../registry/entities/registry.entity';
import { RegistryImageService } from '../../registry/services/registry-image.service';
import { Service } from '../../service/entities/service.entity';
import type { ServiceRelease } from '../../service/schemas/service-release.schema';
import { Volume } from '../../volume/entities/volume.entity';
import type { VolumeDatabaseData } from '../../volume/schemas/volume-database-data.schema';
import { DATABASE_LOG } from '../constants/database.constants';
import { DATABASE_ENGINES } from '../engines/database-engines';
import type { Database } from '../entities/database.entity';
import { DATABASE_ERRORS } from '../exceptions/database-rule.exception';
import {
	formatDatabaseVersion,
	parseDatabaseVersion,
} from '../utils/database-version.util';
import type { DatabaseRecord } from './database.service';

@Injectable()
export class DatabaseVersionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly images: RegistryImageService
	) {}

	async ofImage(
		{ engine }: Database,
		image: string,
		registry: Registry | null
	): Promise<string | null> {
		const { versionVariable } = DATABASE_ENGINES[engine];
		if (!versionVariable) return null;
		const environment = await this.images.environment(image, registry);
		const version = parseDatabaseVersion(
			environment.get(versionVariable) ?? ''
		);
		return version && formatDatabaseVersion(version);
	}

	async changesDataFormat(
		{ engine }: Database,
		data: VolumeDatabaseData | null,
		release: ServiceRelease,
		context: DeploymentStepContext
	): Promise<boolean> {
		const image = releaseImage(release);
		if (!data || data.image === image) return false;
		const from = parseDatabaseVersion(data.version ?? '');
		const to = parseDatabaseVersion(release.dataVersion ?? '');
		if (!data.version || !from || !release.dataVersion || !to) {
			await context.log([DATABASE_LOG.unknownVersion(image, data.image)]);
			return true;
		}
		const { upgradeBlocker } = DATABASE_ENGINES[engine];
		const blocker = upgradeBlocker(from, to);
		if (blocker) throw DATABASE_ERRORS.versionBlocked(blocker);
		if (release.dataVersion !== data.version) {
			await context.log([
				DATABASE_LOG.upgrade(data.version, release.dataVersion),
			]);
		}
		return upgradeBlocker(to, from) !== null;
	}

	async record(
		{ service, database: { engine } }: DatabaseRecord,
		release: ServiceRelease
	): Promise<void> {
		const manager = this.entityManager.fork();
		const { dataVolumeId } = await manager.findOneOrFail(Service, {
			id: service.id,
		});
		if (!dataVolumeId) return;
		await manager.nativeUpdate(
			Volume,
			{ id: dataVolumeId },
			{
				databaseData: {
					engine,
					image: releaseImage(release),
					version: release.dataVersion,
				},
			}
		);
	}
}

function releaseImage({ pod }: ServiceRelease): string {
	return pod.spec.containers[0].image;
}
