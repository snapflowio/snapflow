/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { enqueueAbuseDestructionEvidence } from '../../../notification/utils/notice-outbox.util';
import { SandboxEvents } from '../../constants/sandbox-events.constants';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxDesiredState } from '../../enums/sandbox-desired-state.enum';
import { SandboxState } from '../../enums/sandbox-state.enum';
import { SandboxDestroyedEvent } from '../../events/sandbox-destroyed.event';
import { SandboxStoppedEvent } from '../../events/sandbox-stopped.event';
import { deletesImmediatelyOnStop } from '../runtime/ephemeral.util';

export interface LifecyclePolicyChange {
	updateData: Partial<Sandbox>;
	persistRelated?: (manager: EntityManager) => Promise<void>;
	publish?: (events: CommittedEventPublisher, updated: Sandbox) => void;
}

export const BULK_STOPPABLE_SANDBOXES: readonly FilterQuery<Sandbox>[] = [
	{
		state: SandboxState.STARTED,
		desiredState: SandboxDesiredState.STARTED,
		pending: false,
	},
	{
		state: SandboxState.PAUSED,
		desiredState: SandboxDesiredState.PAUSED,
		pending: false,
	},
	{
		state: SandboxState.PAUSED,
		desiredState: SandboxDesiredState.STARTED,
		pausedForPayment: true,
	},
];

export function bulkStopGuard(
	sandbox: Pick<Sandbox, 'pending' | 'pausedForPayment' | 'state'>
): FilterQuery<Sandbox> {
	return {
		pending: sandbox.pending,
		pausedForPayment: sandbox.pausedForPayment,
		state: sandbox.state,
	};
}

function publishStopped(
	events: CommittedEventPublisher,
	updated: Sandbox
): void {
	events.publish(SandboxEvents.STOPPED, new SandboxStoppedEvent(updated));
}

export function deletePolicy(sandbox: Sandbox): LifecyclePolicyChange {
	return {
		updateData: Sandbox.getSoftDeleteUpdate(sandbox),
		persistRelated: (manager) =>
			enqueueAbuseDestructionEvidence(manager, sandbox.id),
		publish: (events, updated) =>
			events.publish(
				SandboxEvents.DESTROYED,
				new SandboxDestroyedEvent(updated)
			),
	};
}

export function stopOrDeletePolicy(sandbox: Sandbox): LifecyclePolicyChange {
	return deletesImmediatelyOnStop(sandbox)
		? deletePolicy(sandbox)
		: {
				updateData: {
					pending: true,
					desiredState: SandboxDesiredState.STOPPED,
				},
				publish: publishStopped,
			};
}
