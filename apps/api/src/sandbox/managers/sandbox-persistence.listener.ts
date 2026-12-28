/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { enqueueRealtimeBroadcasts } from '../../notification/utils/realtime-broadcast.util';
import { enqueueSandboxMachineUnavailableNotice } from '../../notification/utils/workload-notice-outbox.util';
import {
	sandboxCreatedWebhook,
	sandboxStateWebhooks,
} from '../../webhook/utils/domain-webhook.util';
import { publishWebhook } from '../../webhook/utils/webhook-publish.util';
import { WorkloadPersistenceEvents } from '../../workload/constants/workload-persistence-events.constants';
import type { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import type { WorkloadPersistedEvent } from '../../workload/events/workload-persisted.event';
import type { WorkloadPersistedUpdateEvent } from '../../workload/events/workload-persisted-update.event';
import { Sandbox } from '../entities/sandbox.entity';
import {
	sandboxCreatedBroadcasts,
	sandboxUpdateBroadcasts,
} from '../utils/sandbox-realtime.util';

const STOPPED_STATES: ReadonlySet<WorkloadState> = new Set([
	WorkloadState.STOPPED,
	WorkloadState.ARCHIVED,
]);

function ownedBySandbox(workload: Workload): boolean {
	return workload.ownerKind === WorkloadOwnerKind.SANDBOX;
}

@Injectable()
export class SandboxPersistenceListener {
	@OnAsyncEvent({ event: WorkloadPersistenceEvents.CREATED })
	async handleCreated({ manager, workload }: WorkloadPersistedEvent) {
		if (!ownedBySandbox(workload)) return;
		await publishWebhook(manager, sandboxCreatedWebhook(workload));
		await enqueueRealtimeBroadcasts(
			manager,
			workload.organizationId,
			sandboxCreatedBroadcasts(workload)
		);
	}

	@OnAsyncEvent({ event: WorkloadPersistenceEvents.UPDATED })
	async handleUpdated(event: WorkloadPersistedUpdateEvent) {
		const { manager, workload, previous } = event;
		if (!ownedBySandbox(workload)) return;
		await enqueueRealtimeBroadcasts(
			manager,
			workload.organizationId,
			sandboxUpdateBroadcasts(event)
		);
		if (
			previous.desiredState !== WorkloadDesiredState.DESTROYED &&
			workload.desiredState === WorkloadDesiredState.DESTROYED
		) {
			await releaseDestroyed(manager, workload.id);
		}
		if (previous.state === workload.state) return;
		await recordStoppedAt(manager, workload);
		for (const publication of sandboxStateWebhooks(workload, previous)) {
			await publishWebhook(manager, publication);
		}
		await enqueueSandboxMachineUnavailableNotice(manager, workload);
	}
}

async function recordStoppedAt(
	manager: EntityManager,
	{ id, state, stateChangedAt }: Workload
): Promise<void> {
	if (state === WorkloadState.STARTED) {
		await manager.nativeUpdate(
			Sandbox,
			{ workload: id, stoppedAt: { $ne: null } },
			{ stoppedAt: null }
		);
		return;
	}
	if (!STOPPED_STATES.has(state)) return;
	await manager.nativeUpdate(
		Sandbox,
		{ workload: id, stoppedAt: null },
		{ stoppedAt: stateChangedAt }
	);
}

async function releaseDestroyed(
	manager: EntityManager,
	workloadId: string
): Promise<void> {
	const sandbox = await manager.findOne(
		Sandbox,
		{ workload: workloadId },
		{ fields: ['id', 'name'] }
	);
	if (!sandbox) return;
	await manager.nativeUpdate(
		Sandbox,
		{ id: sandbox.id },
		{
			name: Sandbox.softDeletedName(sandbox.name),
			joinEnvironmentNetwork: false,
		}
	);
}
