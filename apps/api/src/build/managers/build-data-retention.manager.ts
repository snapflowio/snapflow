/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { MILLISECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { addMilliseconds } from '../../common/utils/time.util';
import { pruneInBatches } from '../../infra/database/utils/batched-prune.util';
import {
	BUILD_CONTEXT_OBJECT_KEY_PATTERN,
	UNREFERENCED_BUILD_OBJECT_RETENTION_DAYS,
} from '../../object-storage/constants/build-context.constants';
import { ObjectStorageService } from '../../object-storage/services/object-storage.service';
import { BuildInfo } from '../entities/build-info.entity';
import {
	type BuildContextObject,
	referencedBuildContexts,
} from '../queries/build-data.query';

const BUILD_DATA_RETENTION = {
	UNUSED_BUILD_INFO_DAYS: 30,
	BATCH_SIZE: 500,
	MAXIMUM_BATCHES: 20,
} as const;

const UNUSED_BUILD_INFO_SQL = `target."lastUsedAt" < transaction_timestamp() - (? * interval '1 day')
	AND NOT EXISTS (SELECT 1 FROM snapshot WHERE snapshot."buildInfoSnapshotRef" = target."snapshotRef")
	AND NOT EXISTS (SELECT 1 FROM workload WHERE workload."buildInfoSnapshotRef" = target."snapshotRef")`;

function buildContextObject(key: string): BuildContextObject | null {
	const context = BUILD_CONTEXT_OBJECT_KEY_PATTERN.exec(key);
	return context ? { key, organizationId: context[1], hash: context[2] } : null;
}

@Injectable()
export class BuildDataRetentionManager {
	private readonly logger = new Logger(BuildDataRetentionManager.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly objectStorage: ObjectStorageService
	) {}

	async prune(): Promise<void> {
		const objects = await this.pruneObjects();
		const buildInfos = await pruneInBatches(this.entityManager.fork(), {
			entity: BuildInfo,
			where: UNUSED_BUILD_INFO_SQL,
			bindings: [BUILD_DATA_RETENTION.UNUSED_BUILD_INFO_DAYS],
			batchSize: BUILD_DATA_RETENTION.BATCH_SIZE,
			maximumBatches: BUILD_DATA_RETENTION.MAXIMUM_BATCHES,
		});
		if (objects + buildInfos > 0) {
			this.logger.log(
				`Pruned ${objects} build contexts and ${buildInfos} unused build definitions`
			);
		}
	}

	private async pruneObjects(): Promise<number> {
		const cutoff = addMilliseconds(
			new Date(),
			-UNREFERENCED_BUILD_OBJECT_RETENTION_DAYS * MILLISECONDS_PER_DAY
		);
		let deleted = 0;
		for await (const objects of this.objectStorage.listObjectPages()) {
			const candidates = objects.flatMap(({ key, lastModified }) => {
				const object = lastModified < cutoff ? buildContextObject(key) : null;
				return object ? [object] : [];
			});
			const referenced = await referencedBuildContexts(
				this.entityManager.fork(),
				candidates
			);
			const unreferenced = candidates
				.filter(({ key }) => !referenced.has(key))
				.map(({ key }) => key);
			await this.objectStorage.deleteObjects(unreferenced);
			deleted += unreferenced.length;
		}
		return deleted;
	}
}
