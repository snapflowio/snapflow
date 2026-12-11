/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CreateRequestContext } from '@mikro-orm/decorators/legacy';
import { EntityManager, MikroORM } from '@mikro-orm/postgresql';
import {
	type BeforeApplicationShutdown,
	Injectable,
	Logger,
} from '@nestjs/common';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { PlatformSnapshotImportService } from '../../snapshot/services/platform-snapshot-import.service';
import { SnapshotService } from '../../snapshot/services/snapshot.service';
import {
	BackoffRecheckLoop,
	combineRecheckOutcomes,
	RECHECK_OUTCOME,
	type RecheckOutcome,
} from '../../snapshot/utils/backoff-recheck-loop.util';
import { TEMPLATE_SNAPSHOT_RETENTION } from '../constants/template.constants';
import type { TemplateVersion } from '../entities/template-version.entity';
import { findRetirableTemplateSnapshotIds } from '../queries/template-version.query';
import { TemplateVersionService } from './template-version.service';

const TEMPLATE_SNAPSHOT_LABEL = 'template snapshot';

@Injectable()
export class TemplateSnapshotBootstrapService
	implements BeforeApplicationShutdown
{
	private readonly logger = new Logger(TemplateSnapshotBootstrapService.name);
	private readonly loop: BackoffRecheckLoop;

	constructor(
		readonly orm: MikroORM,
		private readonly entityManager: EntityManager,
		private readonly versions: TemplateVersionService,
		private readonly imports: PlatformSnapshotImportService,
		private readonly snapshots: SnapshotService,
		private readonly locks: RedisLockProvider
	) {
		this.loop = new BackoffRecheckLoop({
			orm,
			logger: this.logger,
			failureMessage: 'Could not import the template snapshots',
			run: (signal) => this.ensure(signal),
		});
	}

	beforeApplicationShutdown(): void {
		this.loop.stop();
	}

	start(): void {
		this.loop.trigger();
	}

	@CreateRequestContext()
	async retireUnusedSnapshots(): Promise<void> {
		await this.locks.runExclusive(
			TEMPLATE_SNAPSHOT_RETENTION.lockKey,
			TEMPLATE_SNAPSHOT_RETENTION.lockTtlSeconds,
			() => this.retire()
		);
	}

	private async ensure(signal: AbortSignal): Promise<RecheckOutcome> {
		await this.versions.syncCatalog();
		const owner = await this.imports.ownerOrganizationId(
			TEMPLATE_SNAPSHOT_LABEL
		);
		if (!owner) return RECHECK_OUTCOME.IDLE;
		const outcomes: RecheckOutcome[] = [];
		for (const version of await this.versions.findCurrentVersions()) {
			outcomes.push(await this.ensureVersion(owner, version, signal));
		}
		await this.retireUnusedSnapshots();
		return combineRecheckOutcomes(outcomes);
	}

	private async ensureVersion(
		owner: string,
		version: TemplateVersion,
		signal: AbortSignal
	): Promise<RecheckOutcome> {
		try {
			return await this.imports.ensure(
				owner,
				{
					label: TEMPLATE_SNAPSHOT_LABEL,
					name: version.snapshotName,
					imageName: version.imageReference,
					resources: {
						cpu: version.manifest.resources.cpu.minimum,
						memory: version.manifest.resources.memoryGiB.minimum,
						disk: version.manifest.resources.diskGiB.minimum,
					},
				},
				signal
			);
		} catch (error) {
			signal.throwIfAborted();
			this.logger.error(
				`Could not import the template snapshot ${version.snapshotName}`,
				error
			);
			return RECHECK_OUTCOME.BACKING_OFF;
		}
	}

	private async retire(): Promise<void> {
		const snapshotIds = await findRetirableTemplateSnapshotIds(
			this.entityManager,
			this.versions.currentVersionKeys()
		);
		for (const snapshotId of snapshotIds) {
			try {
				await this.snapshots.setSnapshotGeneralStatus(snapshotId, false);
				await this.snapshots.removeSnapshot(snapshotId);
				this.logger.log(`Retired the unused template snapshot ${snapshotId}`);
			} catch (error) {
				this.logger.error(
					`Could not retire the template snapshot ${snapshotId}`,
					error
				);
			}
		}
	}
}
