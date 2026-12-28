/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import type { Snapshot } from '../../snapshot/entities/snapshot.entity';
import type { VolumeDto } from '../../volume/dto/volume.dto';
import type { Workload } from '../../workload/entities/workload.entity';
import type { WorkloadStopCause } from '../../workload/enums/workload-stop-cause.enum';
import type { WorkloadTerminationFields } from '../../workload/utils/state/workload-termination.util';
import {
	SANDBOX_STATE_WEBHOOK_EVENT,
	SNAPSHOT_STATE_WEBHOOK_EVENT,
	VOLUME_STATE_WEBHOOK_EVENT,
} from '../constants/webhook-event-mapping.constants';
import { WebhookEventType } from '../enums/webhook-event-type.enum';
import type { WebhookPublication } from '../types/webhook-payload.types';
import { occurrenceWebhook, onceWebhook } from './resource-webhook.util';

type SandboxWebhookFields = Pick<
	Workload,
	'id' | 'organizationId' | 'name' | 'state' | 'errorReason' | 'updatedAt'
> &
	WorkloadTerminationFields;

type SnapshotWebhookFields = Pick<
	Snapshot,
	'id' | 'organizationId' | 'name' | 'state' | 'errorReason' | 'updatedAt'
>;

function terminationData(sandbox: WorkloadTerminationFields) {
	if (sandbox.terminationReason === null || sandbox.terminatedAt === null) {
		return null;
	}
	return {
		reason: sandbox.terminationReason,
		exitCode: sandbox.terminationExitCode,
		signal: sandbox.terminationSignal,
		message: sandbox.terminationMessage,
		at: sandbox.terminatedAt.toISOString(),
		restarts: sandbox.workloadRestartCount,
		restartLimitReached: sandbox.restartLimitReached,
	};
}

export function sandboxCreatedWebhook(sandbox: Workload): WebhookPublication {
	return onceWebhook({
		organizationId: sandbox.organizationId,
		type: WebhookEventType.SANDBOX_CREATED,
		resourceId: sandbox.id,
		data: {
			sandboxId: sandbox.id,
			organizationId: sandbox.organizationId,
			name: sandbox.name,
			snapshot: sandbox.snapshot ?? null,
			state: sandbox.state,
			cpu: sandbox.cpu,
			memoryGib: sandbox.mem,
			diskGib: sandbox.disk,
			gpu: sandbox.gpu,
			createdAt: sandbox.createdAt.toISOString(),
		},
	});
}

export function sandboxStateWebhooks(
	sandbox: SandboxWebhookFields,
	previous: Pick<Workload, 'state'>
): WebhookPublication[] {
	if (previous.state === sandbox.state) return [];
	const data = {
		sandboxId: sandbox.id,
		organizationId: sandbox.organizationId,
		name: sandbox.name,
		state: sandbox.state,
		previousState: previous.state,
		errorReason: sandbox.errorReason,
		termination: terminationData(sandbox),
		updatedAt: sandbox.updatedAt.toISOString(),
	};
	const specific = SANDBOX_STATE_WEBHOOK_EVENT[sandbox.state];
	const types = specific
		? [specific, WebhookEventType.SANDBOX_STATE_UPDATED]
		: [WebhookEventType.SANDBOX_STATE_UPDATED];
	const occurrence = randomUUID();
	return types.map((type) => {
		const webhook = {
			organizationId: sandbox.organizationId,
			type,
			resourceId: sandbox.id,
			data,
		};
		return type === WebhookEventType.SANDBOX_DELETED
			? onceWebhook(webhook)
			: occurrenceWebhook({ ...webhook, occurrence });
	});
}

export function sandboxPreemptedWebhook(
	sandbox: Pick<Workload, 'id' | 'organizationId' | 'name'>,
	machineId: string,
	preemptedAt: Date,
	cause: WorkloadStopCause
): WebhookPublication {
	return occurrenceWebhook({
		organizationId: sandbox.organizationId,
		type: WebhookEventType.SANDBOX_PREEMPTED,
		resourceId: sandbox.id,
		data: {
			sandboxId: sandbox.id,
			organizationId: sandbox.organizationId,
			name: sandbox.name,
			machineId,
			preemptedAt: preemptedAt.toISOString(),
			cause,
		},
	});
}

export function snapshotStateWebhook(
	snapshot: SnapshotWebhookFields,
	previous: Pick<Snapshot, 'state'>
): WebhookPublication | null {
	const type = SNAPSHOT_STATE_WEBHOOK_EVENT[snapshot.state];
	if (!type || !snapshot.organizationId || previous.state === snapshot.state) {
		return null;
	}
	return occurrenceWebhook({
		organizationId: snapshot.organizationId,
		type,
		resourceId: snapshot.id,
		data: {
			snapshotId: snapshot.id,
			organizationId: snapshot.organizationId,
			name: snapshot.name,
			state: snapshot.state,
			previousState: previous.state,
			errorReason: snapshot.errorReason,
			updatedAt: snapshot.updatedAt.toISOString(),
		},
	});
}

export function snapshotDeletedWebhook(
	snapshot: Pick<Snapshot, 'id' | 'organizationId' | 'name'>,
	deletedAt: Date
): WebhookPublication | null {
	if (!snapshot.organizationId) return null;
	return onceWebhook({
		organizationId: snapshot.organizationId,
		type: WebhookEventType.SNAPSHOT_DELETED,
		resourceId: snapshot.id,
		data: {
			snapshotId: snapshot.id,
			organizationId: snapshot.organizationId,
			name: snapshot.name,
			deletedAt: deletedAt.toISOString(),
		},
	});
}

function volumeData(volume: VolumeDto) {
	return {
		volumeId: volume.id,
		organizationId: volume.organizationId,
		name: volume.name,
		state: volume.state,
		errorReason: volume.errorReason ?? null,
		updatedAt: volume.updatedAt,
	};
}

export function volumeCreatedWebhook(
	volume: VolumeDto
): WebhookPublication | null {
	if (!volume.organizationId) return null;
	return onceWebhook({
		organizationId: volume.organizationId,
		type: WebhookEventType.VOLUME_CREATED,
		resourceId: volume.id,
		data: volumeData(volume),
	});
}

export function volumeStateWebhook(
	volume: VolumeDto,
	previousState: VolumeDto['state']
): WebhookPublication | null {
	const type = VOLUME_STATE_WEBHOOK_EVENT[volume.state];
	if (!type || !volume.organizationId || previousState === volume.state) {
		return null;
	}
	const webhook = {
		organizationId: volume.organizationId,
		type,
		resourceId: volume.id,
		data: { ...volumeData(volume), previousState },
	};
	return type === WebhookEventType.VOLUME_DELETED
		? onceWebhook(webhook)
		: occurrenceWebhook({ ...webhook, occurrence: volume.updatedAt });
}
