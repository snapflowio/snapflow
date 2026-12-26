/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REALTIME_TOPIC } from '@snapflow/schemas/notification/constants/realtime.constants';
import { Deployment } from '../../../deployment/entities/deployment.entity';
import {
	organizationBroadcast,
	outboxSource,
} from '../../utils/realtime-outbox-source.util';

function deploymentReference(deployment: Deployment) {
	return {
		deploymentId: deployment.id,
		serviceId: deployment.serviceId,
		previewDeploymentId: deployment.previewDeploymentId,
		status: deployment.status,
	};
}

export const deploymentRealtimeSource = outboxSource(Deployment, {
	created: (deployment) =>
		organizationBroadcast(deployment.organizationId, {
			topic: REALTIME_TOPIC.DEPLOYMENT_CREATED,
			data: deploymentReference(deployment),
		}),
	updated: {
		updatedAt: (deployment) =>
			organizationBroadcast(deployment.organizationId, {
				topic: REALTIME_TOPIC.DEPLOYMENT_UPDATED,
				data: deploymentReference(deployment),
			}),
	},
	deleted: (deployment) =>
		organizationBroadcast(deployment.organizationId, {
			topic: REALTIME_TOPIC.DEPLOYMENT_REMOVED,
			data: deploymentReference(deployment),
		}),
});
