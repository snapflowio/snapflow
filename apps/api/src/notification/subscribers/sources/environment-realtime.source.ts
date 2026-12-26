/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { Environment } from '../../../environment/entities/environment.entity';
import {
	organizationBroadcast,
	outboxSource,
} from '../../utils/realtime-outbox-source.util';

export const environmentRealtimeSource = outboxSource(Environment, {
	created: (environment) =>
		organizationBroadcast(environment.organizationId, {
			topic: REALTIME_TOPIC.ENVIRONMENT_CREATED,
			data: {
				environmentId: environment.id,
				projectId: environment.projectId,
			},
		}),
	updated: {
		updatedAt: (environment) =>
			organizationBroadcast(environment.organizationId, {
				topic: REALTIME_TOPIC.ENVIRONMENT_UPDATED,
				data: {
					environmentId: environment.id,
					projectId: environment.projectId,
				},
			}),
	},
	deleted: (environment) =>
		organizationBroadcast(environment.organizationId, {
			topic: REALTIME_TOPIC.ENVIRONMENT_REMOVED,
			data: {
				environmentId: environment.id,
				projectId: environment.projectId,
			},
		}),
});
