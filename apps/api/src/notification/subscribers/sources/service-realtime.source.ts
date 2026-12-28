/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { Service } from '../../../service/entities/service.entity';
import {
	organizationBroadcast,
	outboxSource,
} from '../../utils/realtime-outbox-source.util';

export const serviceRealtimeSource = outboxSource(Service, {
	created: (service) =>
		organizationBroadcast(service.organizationId, {
			topic: REALTIME_TOPIC.SERVICE_CREATED,
			data: { serviceId: service.id, environmentId: service.environmentId },
		}),
	updated: {
		updatedAt: (service) =>
			organizationBroadcast(service.organizationId, {
				topic: REALTIME_TOPIC.SERVICE_UPDATED,
				data: { serviceId: service.id, environmentId: service.environmentId },
			}),
	},
	deleted: (service) =>
		organizationBroadcast(service.organizationId, {
			topic: REALTIME_TOPIC.SERVICE_REMOVED,
			data: { serviceId: service.id, environmentId: service.environmentId },
		}),
});
