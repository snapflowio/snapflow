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
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { pruneInBatches } from '../../infra/database/utils/batched-prune.util';
import { WorkloadConnectionRecord } from '../../workload/entities/workload-connection-record.entity';
import { ABUSE_EVIDENCE_CLEANUP_JOB } from '../constants/abuse-report.constants';
import { CONNECTION_RECORDS } from '../constants/isp-complaint.constants';
import { AbuseEvidence } from '../entities/abuse-evidence.entity';
import { releaseAbuseHostnames } from '../queries/abuse-hostname.query';
import { expireConnectionCoverage } from '../queries/connection-coverage.query';

const EXPIRED_EVIDENCE_SQL = 'target."retainUntil" < now()';
const EXPIRED_CONNECTION_RECORD_SQL =
	'target."bucketStart" < now() - make_interval(secs => ?)';

@Injectable()
export class AbuseRetentionService {
	private readonly connectionRecordSeconds: number;

	constructor(
		private readonly entityManager: EntityManager,
		config: TypedConfigService
	) {
		this.connectionRecordSeconds =
			config.get('retention.workloadConnectionRecordDays') * SECONDS_PER_DAY;
	}

	releaseHostnames(): Promise<void> {
		return releaseAbuseHostnames(this.entityManager.fork());
	}

	async expire(): Promise<void> {
		await this.expireEvidence();
		await this.expireConnections();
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
			entity: WorkloadConnectionRecord,
			where: EXPIRED_CONNECTION_RECORD_SQL,
			bindings: [this.connectionRecordSeconds],
			batchSize: CONNECTION_RECORDS.cleanupBatchSize,
			maximumBatches: CONNECTION_RECORDS.cleanupMaximumBatches,
		});
		await expireConnectionCoverage(manager, this.connectionRecordSeconds);
	}
}
