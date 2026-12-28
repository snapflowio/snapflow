/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import type { NotificationEmitter } from '../../notification/gateways/notification-emitter.abstract';
import type { OrganizationLogSource } from '../types/log-source.types';

export function announceLogLines(
	emitter: NotificationEmitter,
	source: OrganizationLogSource
): void {
	const { kind, id, organizationId, serviceId, sandboxId } = source;
	if (kind === LogSourceKind.WORKLOAD && !serviceId && !sandboxId) return;
	emitter.emitBroadcast(organizationId, {
		topic: REALTIME_TOPIC.LOG_APPENDED,
		data: {
			sourceKind: kind,
			sourceId: id,
			serviceId: serviceId ?? null,
			sandboxId: sandboxId ?? null,
		},
	});
}
