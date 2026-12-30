/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CREDENTIAL_ASSIGNABLE_STATEMENT } from '@snapflow/organization-access';
import { LogSourceKind } from '@snapflow/schemas/log/enums/log-source-kind.enum';
import {
	REALTIME_TOPIC,
	type RealtimeTopic,
} from '@snapflow/schemas/notification/constants/realtime.constants';

export const NOTIFICATION_LIMITS = {
	maximumConnections: 1_000,
	maximumConnectionsPerUser: 5,
	maximumInboundMessageBytes: 16 * 1_024,
	authorizationRevalidationMilliseconds: 15 * 60_000,
} as const;

export const NOTIFICATION_ROOM_PREFIXES = {
	ORGANIZATION: 'organization',
	MEMBER: 'member',
	RESOURCE: 'resource',
	USER: 'user',
	CREDENTIAL: 'credential',
} as const;

export const ONLINE_USERS_ROOM = 'online-users';

export const REALTIME_RESOURCE_READ_PERMISSIONS = {
	sandboxes: ['read', 'write', 'delete'],
	snapshots: ['read', 'write', 'delete'],
	volumes: ['read'],
	machines: ['read'],
	billing: ['read'],
	projects: ['read'],
	environments: ['read'],
	services: ['read'],
	deployments: ['read'],
} as const satisfies {
	[Resource in keyof typeof CREDENTIAL_ASSIGNABLE_STATEMENT]?: readonly (typeof CREDENTIAL_ASSIGNABLE_STATEMENT)[Resource][number][];
};

export type RealtimeResource = keyof typeof REALTIME_RESOURCE_READ_PERMISSIONS;

export const REALTIME_TOPIC_RESOURCE = {
	[REALTIME_TOPIC.DEPLOYMENT_CREATED]: 'deployments',
	[REALTIME_TOPIC.DEPLOYMENT_REMOVED]: 'deployments',
	[REALTIME_TOPIC.DEPLOYMENT_UPDATED]: 'deployments',
	[REALTIME_TOPIC.FUNDING_NOTICE]: 'billing',
	[REALTIME_TOPIC.LOG_APPENDED]: 'sandboxes',
	[REALTIME_TOPIC.MACHINE_CREATED]: 'machines',
	[REALTIME_TOPIC.MACHINE_STATE_UPDATED]: 'machines',
	[REALTIME_TOPIC.MACHINE_UNSCHEDULABLE_UPDATED]: 'machines',
	[REALTIME_TOPIC.ENVIRONMENT_CREATED]: 'environments',
	[REALTIME_TOPIC.ENVIRONMENT_REMOVED]: 'environments',
	[REALTIME_TOPIC.ENVIRONMENT_UPDATED]: 'environments',
	[REALTIME_TOPIC.PROJECT_CREATED]: 'projects',
	[REALTIME_TOPIC.PROJECT_REMOVED]: 'projects',
	[REALTIME_TOPIC.PROJECT_UPDATED]: 'projects',
	[REALTIME_TOPIC.SERVICE_CREATED]: 'services',
	[REALTIME_TOPIC.SERVICE_REMOVED]: 'services',
	[REALTIME_TOPIC.SERVICE_UPDATED]: 'services',
	[REALTIME_TOPIC.SANDBOX_CREATED]: 'sandboxes',
	[REALTIME_TOPIC.SANDBOX_DESIRED_STATE_UPDATED]: 'sandboxes',
	[REALTIME_TOPIC.SANDBOX_ENVIRONMENT_UPDATED]: 'sandboxes',
	[REALTIME_TOPIC.SANDBOX_PRICE_INCREASE_SCHEDULED]: 'sandboxes',
	[REALTIME_TOPIC.SANDBOX_STATE_UPDATED]: 'sandboxes',
	[REALTIME_TOPIC.SNAPSHOT_CREATED]: 'snapshots',
	[REALTIME_TOPIC.SNAPSHOT_REMOVED]: 'snapshots',
	[REALTIME_TOPIC.SNAPSHOT_STATE_UPDATED]: 'snapshots',
	[REALTIME_TOPIC.VOLUME_CREATED]: 'volumes',
	[REALTIME_TOPIC.VOLUME_LAST_USED_AT_UPDATED]: 'volumes',
	[REALTIME_TOPIC.VOLUME_STATE_UPDATED]: 'volumes',
} as const satisfies Record<RealtimeTopic, RealtimeResource>;

export const LOG_SOURCE_REALTIME_RESOURCE = {
	[LogSourceKind.WORKLOAD]: 'sandboxes',
	[LogSourceKind.BUILD]: 'sandboxes',
	[LogSourceKind.DEPLOYMENT]: 'deployments',
} as const satisfies Record<LogSourceKind, RealtimeResource>;
