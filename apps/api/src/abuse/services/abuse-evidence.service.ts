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
import { Injectable } from '@nestjs/common';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { errorMessage } from '../../common/utils/error/error.util';
import { addSeconds } from '../../common/utils/time.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { Machine } from '../../machine/entities/machine.entity';
import { AbuseNoticeEvents } from '../../notification/constants/notice.constants';
import type { AbuseDestructionEvidenceEvent } from '../../notification/events/abuse-destruction-evidence.event';
import { Organization } from '../../organization/entities/organization.entity';
import { Sandbox } from '../../sandbox/entities/sandbox.entity';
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
import { SandboxConnectionRecord } from '../entities/sandbox-connection-record.entity';
import { AbuseEvidenceKind } from '../enums/abuse-evidence-kind.enum';
import {
	type AbuseEvidencePayload,
	connectionRecordsPayload,
	previewCapturePayload,
	type SandboxSnapshotPayload,
	sandboxSnapshotPayload,
} from '../utils/abuse-evidence.util';

type CaseOrigin = Pick<AbuseCase, 'id' | 'firstSeenAt'>;

type EvidenceOptions = { previewUrl: string | null; restricted: boolean };

@Injectable()
export class AbuseEvidenceService {
	constructor(private readonly entityManager: EntityManager) {}

	async capture(
		caseId: string,
		sandboxId: string,
		options: EvidenceOptions
	): Promise<void> {
		const manager = this.entityManager.fork();
		const abuseCase = await manager.findOneOrFail(
			AbuseCase,
			{ id: caseId },
			{ fields: ['id', 'firstSeenAt'] }
		);
		await this.record(manager, abuseCase, sandboxId, options);
		await manager.flush();
	}

	@OnAsyncEvent({ event: AbuseNoticeEvents.CAPTURE_DESTRUCTION_EVIDENCE })
	@IsolatedEntityManagerContext()
	async captureBeforeDestruction({
		sandboxId,
	}: AbuseDestructionEvidenceEvent): Promise<void> {
		await this.entityManager.fork().transactional(async (manager) => {
			const abuseCase = await manager.findOne(
				AbuseCase,
				{ sandboxId },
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
			await this.record(manager, abuseCase, sandboxId, {
				previewUrl: null,
				restricted: false,
			});
		});
	}

	private async record(
		manager: EntityManager,
		abuseCase: CaseOrigin,
		sandboxId: string,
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
		const snapshot = await this.sandboxSnapshot(manager, sandboxId);
		const connections = await this.connectionRecords(
			manager,
			sandboxId,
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
		if (options.previewUrl && !options.restricted) {
			payloads.push(await capturePreview(options.previewUrl));
		}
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

	private async sandboxSnapshot(manager: EntityManager, sandboxId: string) {
		const sandbox = await manager.findOne(
			Sandbox,
			{ id: sandboxId },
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
		sandboxId: string,
		now: Date,
		capturedSince: Date
	) {
		const lookback = addSeconds(now, -CONNECTION_RECORDS.retentionSeconds);
		const uncaptured = addSeconds(
			capturedSince,
			-CONNECTION_RECORDS.bucketSeconds
		);
		const records = await manager.find(
			SandboxConnectionRecord,
			{
				workloadId: sandboxId,
				workloadKind: ConnectionWorkloadKind.SANDBOX,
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

async function capturePreview(url: string) {
	try {
		const response = await fetch(url, {
			redirect: 'manual',
			headers: { 'user-agent': PREVIEW_CAPTURE.userAgent },
			signal: AbortSignal.timeout(PREVIEW_CAPTURE.timeoutMilliseconds),
		});
		const { body, truncated } = await boundedText(response);
		return previewCapturePayload(url, {
			status: response.status,
			finalUrl: response.url,
			headers: Object.fromEntries(response.headers.entries()),
			body,
			truncated,
		});
	} catch (error) {
		return previewCapturePayload(url, { error: errorMessage(error) });
	}
}

async function boundedText(
	response: Response
): Promise<{ body: string | null; truncated: boolean }> {
	if (!response.body) return { body: null, truncated: false };
	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let received = 0;
	while (received < PREVIEW_CAPTURE.maximumBodyBytes) {
		const { done, value } = await reader.read();
		if (done) {
			return { body: decode(chunks), truncated: false };
		}
		chunks.push(value);
		received += value.byteLength;
	}
	await reader.cancel();
	return { body: decode(chunks), truncated: true };
}

function decode(chunks: readonly Uint8Array[]): string {
	return new TextDecoder().decode(Buffer.concat(chunks));
}
