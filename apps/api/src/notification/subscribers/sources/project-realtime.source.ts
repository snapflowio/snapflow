/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { Project } from '../../../project/entities/project.entity';
import {
	organizationBroadcast,
	outboxSource,
} from '../../utils/realtime-outbox-source.util';

export const projectRealtimeSource = outboxSource(Project, {
	created: (project) =>
		organizationBroadcast(project.organizationId, {
			topic: REALTIME_TOPIC.PROJECT_CREATED,
			data: { projectId: project.id },
		}),
	updated: {
		updatedAt: (project) =>
			organizationBroadcast(project.organizationId, {
				topic: REALTIME_TOPIC.PROJECT_UPDATED,
				data: { projectId: project.id },
			}),
	},
	deleted: (project) =>
		organizationBroadcast(project.organizationId, {
			topic: REALTIME_TOPIC.PROJECT_REMOVED,
			data: { projectId: project.id },
		}),
});
