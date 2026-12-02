/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CommittedEventPublisher } from '../../../infra/database/services/committed-event-publisher.service';
import { SandboxEvents } from '../../constants/sandbox-events.constants';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxDesiredState } from '../../enums/sandbox-desired-state.enum';
import { SandboxDestroyedEvent } from '../../events/sandbox-destroyed.event';
import { SandboxStoppedEvent } from '../../events/sandbox-stopped.event';
import { deletesImmediatelyOnStop } from '../runtime/ephemeral.util';

export interface LifecyclePolicyChange {
	updateData: Partial<Sandbox>;
	publish?: (events: CommittedEventPublisher, updated: Sandbox) => void;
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
