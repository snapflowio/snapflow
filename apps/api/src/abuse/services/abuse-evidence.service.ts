/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { errorMessage } from '../../common/utils/error/error.util';
import { addDays, addSeconds } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OUTBOUND_GET_METHOD } from '../../infra/outbound/constants/outbound.constants';
import type { OutboundResponse } from '../../infra/outbound/types/outbound.types';
import { OutboundHttpClient } from '../../infra/outbound/utils/outbound-http-client.util';
import { Machine } from '../../machine/entities/machine.entity';
import { AbuseNoticeEvents } from '../../notification/constants/notice.constants';
import type { AbuseDestructionEvidenceEvent } from '../../notification/events/abuse-destruction-evidence.event';
import { Organization } from '../../organization/entities/organization.entity';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadConnectionRecord } from '../../workload/entities/workload-connection-record.entity';
import {
	ABUSE_EVIDENCE_RETENTION,
	PREVIEW_CAPTURE,
} from '../constants/abuse-report.constants';
import {
	CONNECTION_RECORDS,
	ConnectionWorkloadKind,
} from '../constants/isp-complaint.constants';
import { AbuseCase } from '../entities/abuse-case.entity';
import { AbuseEvidence } from '../entities/abuse-evidence.entity';
import { AbuseReport } from '../entities/abuse-report.entity';
import { AbuseEvidenceKind } from '../enums/abuse-evidence-kind.enum';
import {
	type AbuseEvidencePayload,
	connectionRecordsPayload,
	previewCapturePayload,
	type SandboxSnapshotPayload,
	sandboxSnapshotPayload,
} from '../utils/abuse-evidence.util';

const NULL_CHARACTER = '\u0000';

type CaseOrigin = Pick<AbuseCase, 'id' | 'firstSeenAt'>;

type PreviewCapture = ReturnType<typeof previewCapturePayload>;

type EvidenceOptions = { page: PreviewCapture | null; restricted: boolean };

@Injectable()
export class AbuseEvidenceService implements OnApplicationShutdown {
	private readonly pages: OutboundHttpClient;

	private readonly connectionRecordDays: number;

	constructor(
		private readonly entityManager: EntityManager,
		config: TypedConfigService
	) {
		this.connectionRecordDays = config.get(
			'retention.workloadConnectionRecordDays'
		);
		const { allowHttp, allowedCidrs } = config.get('webhooks');
		this.pages = new OutboundHttpClient({
			allowHttp,
			allowedCidrs,
			totalTimeoutMilliseconds: PREVIEW_CAPTURE.timeoutMilliseconds,
		});
	}

	onApplicationShutdown(): Promise<void> {
		return this.pages.close();
	}

	async capturePage(url: string): Promise<PreviewCapture> {
		try {
			const response = await this.pages.request({
				url,
				method: OUTBOUND_GET_METHOD,
				headers: { 'user-agent': PREVIEW_CAPTURE.userAgent },
				maxResponseBytes: PREVIEW_CAPTURE.maximumBodyBytes,
				maxRedirects: 0,
			});
			return previewCapturePayload(url, {
				status: response.status,
				finalUrl: response.url.href,
				headers: flatHeaders(response.headers),
				body: storableText(response.body),
				truncated: response.truncated,
			});
		} catch (error) {
			return previewCapturePayload(url, { error: errorMessage(error) });
		}
	}

	async capture(
		caseId: string,
		workloadId: string,
		options: EvidenceOptions
	): Promise<void> {
		const manager = this.entityManager.fork();
		const abuseCase = await manager.findOneOrFail(
			AbuseCase,
			{ id: caseId },
			{ fields: ['id', 'firstSeenAt'] }
		);
		await this.record(manager, abuseCase, workloadId, options);
		await manager.flush();
	}

	@OnAsyncEvent({ event: AbuseNoticeEvents.CAPTURE_DESTRUCTION_EVIDENCE })
	@IsolatedEntityManagerContext()
	async captureBeforeDestruction({
		workloadId,
	}: AbuseDestructionEvidenceEvent): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const workload = await manager.findOne(
				Workload,
				{ id: workloadId },
				{ fields: ['ownerKind', 'ownerId', 'createdAt'] }
			);
			if (!workload) return;
			const { ownerKind, ownerId, createdAt } = workload;
			const abuseCase = await manager.findOne(
				AbuseCase,
				{
					ownerKind,
					ownerId,
					$or: [{ resolvedAt: null }, { resolvedAt: { $gte: createdAt } }],
				},
				{
					fields: ['id', 'firstSeenAt'],
					orderBy: { firstSeenAt: QueryOrder.DESC },
					lockMode: LockMode.PESSIMISTIC_WRITE,
				}
			);
			if (!abuseCase) return;
			const reported = await manager.count(AbuseReport, {
				abuseCaseId: abuseCase.id,
			});
			const preserved = await manager.count(AbuseEvidence, {
				abuseCaseId: abuseCase.id,
			});
			if (reported > 0 || preserved > 0) return;
			await this.record(manager, abuseCase, workloadId, {
				page: null,
				restricted: false,
			});
		});
	}

	private async record(
		manager: EntityManager,
		abuseCase: CaseOrigin,
		workloadId: string,
		options: EvidenceOptions
	): Promise<void> {
		const caseId = abuseCase.id;
		const now = await databaseNow(manager);
		const retainUntil = addSeconds(
			now,
			options.restricted
				? ABUSE_EVIDENCE_RETENTION.restrictedSeconds
				: ABUSE_EVIDENCE_RETENTION.standardSeconds
		);
		const sameCase = { abuseCaseId: caseId, restricted: options.restricted };
		const newestFirst = { orderBy: { createdAt: QueryOrder.DESC } } as const;
		const [previousSnapshot, previousConnections] = await Promise.all([
			manager.findOne(
				AbuseEvidence,
				{ ...sameCase, kind: AbuseEvidenceKind.SANDBOX_SNAPSHOT },
				{ ...newestFirst, fields: ['id', 'payload'] }
			),
			manager.findOne(
				AbuseEvidence,
				{ ...sameCase, kind: AbuseEvidenceKind.CONNECTION_RECORDS },
				{ ...newestFirst, fields: ['createdAt'] }
			),
		]);
		const snapshot = await this.sandboxSnapshot(manager, workloadId);
		const connections = await this.connectionRecords(
			manager,
			workloadId,
			now,
			previousConnections?.createdAt ?? abuseCase.firstSeenAt
		);
		const payloads: AbuseEvidencePayload[] = [];
		if (
			snapshot &&
			previousSnapshot &&
			sameSandboxSnapshot(previousSnapshot.payload, snapshot)
		) {
			await this.extendRetention(
				manager,
				{ id: previousSnapshot.id },
				retainUntil
			);
		} else if (snapshot) {
			payloads.push(snapshot);
		}
		if (previousConnections) {
			await this.extendRetention(
				manager,
				{ ...sameCase, kind: AbuseEvidenceKind.CONNECTION_RECORDS },
				retainUntil
			);
		}
		if (connections.records.length > 0 || !previousConnections) {
			payloads.push(connections);
		}
		if (options.page) payloads.push(options.page);
		for (const payload of payloads) {
			manager.create(AbuseEvidence, {
				abuseCaseId: caseId,
				kind: payload.kind,
				restricted: options.restricted,
				payload,
				retainUntil,
			});
		}
	}

	private async sandboxSnapshot(manager: EntityManager, workloadId: string) {
		const sandbox = await manager.findOne(
			Workload,
			{ id: workloadId },
			{
				fields: [
					'id',
					'name',
					'organizationId',
					'machineId',
					'snapshot',
					'sourceImage',
					'state',
					'createdAt',
				],
			}
		);
		if (!sandbox) return null;
		const [organization, machine] = await Promise.all([
			manager.findOne(
				Organization,
				{ id: sandbox.organizationId },
				{ fields: ['id', 'name'] }
			),
			sandbox.machineId
				? manager.findOne(
						Machine,
						{ id: sandbox.machineId },
						{ fields: ['id', 'name', 'organizationId', 'country'] }
					)
				: null,
		]);
		return sandboxSnapshotPayload(sandbox, organization, machine);
	}

	private async extendRetention(
		manager: EntityManager,
		where: FilterQuery<AbuseEvidence>,
		retainUntil: Date
	): Promise<void> {
		await manager.nativeUpdate(
			AbuseEvidence,
			{ $and: [where, { retainUntil: { $lt: retainUntil } }] },
			{ retainUntil }
		);
	}

	private async connectionRecords(
		manager: EntityManager,
		workloadId: string,
		now: Date,
		capturedSince: Date
	) {
		const lookback = addDays(now, -this.connectionRecordDays);
		const uncaptured = addSeconds(
			capturedSince,
			-CONNECTION_RECORDS.bucketSeconds
		);
		const records = await manager.find(
			WorkloadConnectionRecord,
			{
				workloadId: workloadId,
				workloadKind: ConnectionWorkloadKind.WORKLOAD,
				lastSeenAt: {
					$gte: new Date(Math.max(uncaptured.getTime(), lookback.getTime())),
				},
			},
			{
				orderBy: { lastSeenAt: QueryOrder.DESC },
				limit: CONNECTION_RECORDS.maximumPerReport + 1,
			}
		);
		const truncated = records.length > CONNECTION_RECORDS.maximumPerReport;
		return connectionRecordsPayload(
			records.slice(0, CONNECTION_RECORDS.maximumPerReport),
			truncated
		);
	}
}

function sameSandboxSnapshot(
	previous: AbuseEvidencePayload,
	current: SandboxSnapshotPayload
): boolean {
	return (
		previous.kind === AbuseEvidenceKind.SANDBOX_SNAPSHOT &&
		previous.sandbox.state === current.sandbox.state &&
		previous.sandbox.snapshot === current.sandbox.snapshot &&
		(previous.machine?.id ?? null) === (current.machine?.id ?? null)
	);
}

function storableText(body: Buffer): string | null {
	return body.toString('utf8').replaceAll(NULL_CHARACTER, '') || null;
}

function flatHeaders(
	headers: OutboundResponse['headers']
): Record<string, string> {
	return Object.fromEntries(
		Object.entries(headers).map(([name, value]) => [name, String(value ?? '')])
	);
}
