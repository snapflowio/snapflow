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
import { Session } from '../../auth/entities/session.entity';
import { LedgerRetentionService } from '../../billing/services/ledger/ledger-retention.service';
import { RETENTION_POLICY } from '../../common/constants/retention-policy.constants';
import { errorMessage } from '../../common/utils/error/error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { DeliveryMessage } from '../../delivery/entities/delivery-message.entity';
import { DeliveryStatus } from '../../delivery/enums/delivery-status.enum';
import {
	pruneInBatches,
	updateInBatches,
} from '../../infra/database/utils/batched-prune.util';
import { LogVolume } from '../../log/entities/log-volume.entity';
import { MachineHealthGap } from '../../machine/entities/machine-health-gap.entity';
import { MachineSession } from '../../machine/entities/machine-session.entity';
import { Job } from '../../machine-job/entities/job.entity';
import { JobProjectionStatus } from '../../machine-job/enums/job-projection-status.enum';
import { JobStatus } from '../../machine-job/enums/job-status.enum';
import { UNMET_DEMAND } from '../../marketplace/constants/marketplace.constants';
import { UnmetDemand } from '../../marketplace/entities/unmet-demand.entity';
import { EdgeSession } from '../../networking/entities/edge-session.entity';
import { RealtimeOutboxStatus } from '../../notification/constants/realtime-outbox.constants';
import { RealtimeOutboxEvent } from '../../notification/entities/realtime-outbox-event.entity';
import { SecretDeliveryEvent } from '../../secrets/entities/secret-delivery-event.entity';
import { SETTLEMENT_ALERT } from '../../settlement/constants/settlement-alert.constants';
import { SettlementAlert } from '../../settlement/entities/alerts/settlement-alert.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { DATA_RETENTION } from '../constants/data-retention.constants';
import type {
	RetentionScrubTarget,
	RetentionTarget,
} from '../types/retention-target.types';
import {
	abuseRecordPruneTargets,
	abuseRecordScrubTargets,
} from '../utils/abuse-record-retention.util';
import { financialRecordPruneTargets } from '../utils/financial-record-retention.util';
import {
	personalDataPruneTargets,
	personalDataScrubTargets,
} from '../utils/personal-data-retention.util';
import { olderThanDays } from '../utils/retention-sql.util';
import {
	sanctionsRecordPruneTargets,
	sanctionsRecordScrubTargets,
} from '../utils/sanctions-record-retention.util';

const RETENTION_TARGETS: readonly RetentionTarget[] = [
	{
		label: 'published outbox events',
		entity: RealtimeOutboxEvent,
		where: `target.status = ? AND ${olderThanDays('target."publishedAt"')}`,
		bindings: [
			RealtimeOutboxStatus.PUBLISHED,
			DATA_RETENTION.PUBLISHED_OUTBOX_DAYS,
		],
	},
	{
		label: 'failed outbox events',
		entity: RealtimeOutboxEvent,
		where: `target.status = ? AND ${olderThanDays('target."updatedAt"')}`,
		bindings: [RealtimeOutboxStatus.FAILED, DATA_RETENTION.FAILED_OUTBOX_DAYS],
	},
	{
		label: 'finished machine jobs',
		entity: Job,
		where: `target.status IN (?, ?) AND target."projectionStatus" IN (?, ?)
			AND ${olderThanDays('target."completedAt"')}
			AND NOT EXISTS (SELECT 1 FROM machine_qualification_challenge challenge WHERE challenge."jobId" = target.id)
			AND NOT EXISTS (SELECT 1 FROM machine_reliability_event event WHERE event."jobId" = target.id)`,
		bindings: [
			JobStatus.COMPLETED,
			JobStatus.FAILED,
			JobProjectionStatus.NOT_REQUIRED,
			JobProjectionStatus.APPLIED,
			DATA_RETENTION.FINISHED_MACHINE_JOB_DAYS,
		],
	},
	{
		label: 'machine jobs whose projection gave up',
		entity: Job,
		where: `target."projectionStatus" = ? AND ${olderThanDays('target."completedAt"')}
			AND NOT EXISTS (SELECT 1 FROM machine_qualification_challenge challenge WHERE challenge."jobId" = target.id)
			AND NOT EXISTS (SELECT 1 FROM machine_reliability_event event WHERE event."jobId" = target.id)`,
		bindings: [
			JobProjectionStatus.FAILED,
			DATA_RETENTION.FAILED_JOB_PROJECTION_DAYS,
		],
	},
	{
		label: 'closed settlement alerts',
		entity: SettlementAlert,
		where: olderThanDays(
			'coalesce(target."acknowledgedAt", target."clearedAt")'
		),
		bindings: [SETTLEMENT_ALERT.CLOSED_RETENTION_DAYS],
	},
	{
		label: 'expired sign-in sessions',
		entity: Session,
		where: olderThanDays('target."expiresAt"'),
		bindings: [DATA_RETENTION.EXPIRED_SESSION_DAYS],
	},
	{
		label: 'ended machine sessions',
		entity: MachineSession,
		where: `${olderThanDays('COALESCE(target."revokedAt", target."expiresAt")')}
			AND NOT EXISTS (SELECT 1 FROM machine_usage_receipt receipt WHERE receipt."sessionId" = target.id)
			AND NOT EXISTS (SELECT 1 FROM secret_delivery_event delivery WHERE delivery."machineSessionId" = target.id)
			AND NOT EXISTS (SELECT 1 FROM machine_observation observation WHERE observation."sessionId" = target.id)`,
		bindings: [DATA_RETENTION.ENDED_MACHINE_SESSION_DAYS],
	},
	{
		label: 'ended edge sessions',
		entity: EdgeSession,
		where: olderThanDays('COALESCE(target."revokedAt", target."expiresAt")'),
		bindings: [DATA_RETENTION.ENDED_EDGE_SESSION_DAYS],
	},
	{
		label: 'daily log volumes',
		entity: LogVolume,
		where: `target.day < (transaction_timestamp() AT TIME ZONE 'UTC')::date - ?::integer`,
		bindings: [DATA_RETENTION.LOG_VOLUME_DAYS],
	},
	{
		label: 'unmet demand records',
		entity: UnmetDemand,
		where: olderThanDays('target."createdAt"'),
		bindings: [UNMET_DEMAND.RETENTION_DAYS],
	},
	{
		label: 'machine health gaps',
		entity: MachineHealthGap,
		where: `${olderThanDays('target."endAt"')}
			AND NOT EXISTS (SELECT 1 FROM workload_usage_periods period
				WHERE period."machineId" = target."machineId" AND period."startAt" < target."endAt")
			AND NOT EXISTS (SELECT 1 FROM volume_usage_period period
				WHERE period."machineId" = target."machineId" AND period."endAt" IS NULL AND period."startAt" < target."endAt")`,
		bindings: [RETENTION_POLICY.billingEvidenceDays],
	},
	{
		label: 'secret delivery events',
		entity: SecretDeliveryEvent,
		where: olderThanDays('target."createdAt"'),
		bindings: [RETENTION_POLICY.billingEvidenceDays],
	},
];

const LEDGER_RETENTION_LABEL =
	'ledger transactions carried into a brought-forward balance';

const settledDeliveries = (retentionDays: number): RetentionTarget => ({
	label: 'settled deliveries',
	entity: DeliveryMessage,
	where: `${olderThanDays('target."createdAt"')}
		AND NOT EXISTS (SELECT 1 FROM delivery WHERE delivery."messageId" = target.id AND delivery.status = ?)`,
	bindings: [retentionDays, DeliveryStatus.PENDING],
});

const DESTROYED_WORKLOAD_SCRUB: RetentionScrubTarget = {
	label: 'destroyed workload secrets',
	entity: Workload,
	where: `target.state = ? AND (target.env <> '{}'::jsonb OR target."encryptedSecretEnv" IS NOT NULL OR target."runtimeSpec" IS NOT NULL)`,
	bindings: [WorkloadState.DESTROYED],
	assignments: `env = '{}'::jsonb, "encryptedSecretEnv" = NULL, "runtimeSpec" = NULL`,
};

@Injectable()
export class DataRetentionService {
	private readonly logger = new Logger(DataRetentionService.name);

	private readonly targets: readonly RetentionTarget[];

	private readonly scrubTargets: readonly RetentionScrubTarget[];

	private readonly financialRecordDays: number;

	constructor(
		private readonly entityManager: EntityManager,
		private readonly ledgerRetention: LedgerRetentionService,
		config: TypedConfigService
	) {
		const periods = config.get('retention');
		this.financialRecordDays = periods.financialRecordDays;
		const sanctions = config.getOrThrow('sanctions');
		const metadata = entityManager.getMetadata();
		this.targets = [
			...RETENTION_TARGETS,
			settledDeliveries(config.get('webhooks.retentionDays')),
			...personalDataPruneTargets(periods),
			...abuseRecordPruneTargets(periods),
			...financialRecordPruneTargets(metadata, periods, sanctions),
			...sanctionsRecordPruneTargets(metadata, sanctions),
		];
		this.scrubTargets = [
			DESTROYED_WORKLOAD_SCRUB,
			...personalDataScrubTargets(periods),
			...abuseRecordScrubTargets(periods),
			...sanctionsRecordScrubTargets(sanctions),
		];
	}

	async prune(): Promise<void> {
		const failures: Error[] = [];
		const attempt = async (label: string, work: () => Promise<number>) => {
			try {
				const affected = await work();
				if (affected > 0)
					this.logger.log(`Retention processed ${affected} ${label}`);
			} catch (error) {
				failures.push(
					new Error(`Retention failed for ${label}: ${errorMessage(error)}`, {
						cause: error,
					})
				);
			}
		};
		for (const { label, ...target } of this.scrubTargets) {
			await attempt(label, () =>
				updateInBatches(this.entityManager.fork(), {
					...target,
					batchSize: DATA_RETENTION.BATCH_SIZE,
					maximumBatches: DATA_RETENTION.MAXIMUM_BATCHES,
				})
			);
		}
		await attempt(LEDGER_RETENTION_LABEL, () =>
			this.ledgerRetention.purge({
				retentionDays: this.financialRecordDays,
				batchSize: DATA_RETENTION.BATCH_SIZE,
				maximumBatches: DATA_RETENTION.MAXIMUM_BATCHES,
			})
		);
		for (const { label, ...target } of this.targets) {
			await attempt(label, () =>
				pruneInBatches(this.entityManager.fork(), {
					...target,
					batchSize: DATA_RETENTION.BATCH_SIZE,
					maximumBatches: DATA_RETENTION.MAXIMUM_BATCHES,
				})
			);
		}
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Data retention failed for ${failures.length} targets`
			);
		}
	}
}
