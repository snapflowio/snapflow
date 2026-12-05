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
import { pruneInBatches } from '../../infra/database/utils/batched-prune.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import {
	ABUSE_EVIDENCE_CLEANUP_JOB,
	ABUSE_HOSTNAME_RELEASE_JOB,
} from '../constants/abuse-report.constants';
import { CONNECTION_RECORDS } from '../constants/isp-complaint.constants';
import { AbuseEvidence } from '../entities/abuse-evidence.entity';
import { SandboxConnectionRecord } from '../entities/sandbox-connection-record.entity';
import { releaseAbuseHostnames } from '../queries/abuse-hostname.query';
import { expireConnectionCoverage } from '../queries/connection-coverage.query';

const EXPIRED_EVIDENCE_SQL = 'target."retainUntil" < now()';
const EXPIRED_CONNECTION_RECORD_SQL =
	'target."bucketStart" < now() - make_interval(secs => ?)';

@Injectable()
export class AbuseRetentionService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly locks: RedisLockProvider
	) {}

	releaseHostnames(): Promise<void> {
		return this.locks.runExclusive(
			ABUSE_HOSTNAME_RELEASE_JOB.lockKey,
			ABUSE_HOSTNAME_RELEASE_JOB.lockTtlSeconds,
			() => releaseAbuseHostnames(this.entityManager.fork())
		);
	}

	expire(): Promise<void> {
		return this.locks.runExclusive(
			ABUSE_EVIDENCE_CLEANUP_JOB.lockKey,
			ABUSE_EVIDENCE_CLEANUP_JOB.lockTtlSeconds,
			async () => {
				await this.expireEvidence();
				await this.expireConnections();
			}
		);
	}

	private async expireEvidence(): Promise<void> {
		await pruneInBatches(this.entityManager.fork(), {
			entity: AbuseEvidence,
			where: EXPIRED_EVIDENCE_SQL,
			bindings: [],
			batchSize: ABUSE_EVIDENCE_CLEANUP_JOB.batchSize,
			maximumBatches: ABUSE_EVIDENCE_CLEANUP_JOB.maximumBatches,
		});
	}

	private async expireConnections(): Promise<void> {
		const manager = this.entityManager.fork();
		await pruneInBatches(manager, {
			entity: SandboxConnectionRecord,
			where: EXPIRED_CONNECTION_RECORD_SQL,
			bindings: [CONNECTION_RECORDS.retentionSeconds],
			batchSize: CONNECTION_RECORDS.cleanupBatchSize,
			maximumBatches: CONNECTION_RECORDS.cleanupMaximumBatches,
		});
		await expireConnectionCoverage(
			manager,
			CONNECTION_RECORDS.retentionSeconds
		);
	}
}
