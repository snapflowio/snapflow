/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MikroORM } from '@mikro-orm/postgresql';
import { APIError } from 'better-auth/api';
import type { AuthMiddlewareContext } from '../../auth/better-auth/hooks/request-session';
import { mapSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { stringField } from '../../common/utils/string-field.util';
import { noticeKey } from '../../notification/utils/notice-outbox.util';
import { enqueueRealtimeOutboxEvent } from '../../notification/utils/realtime-outbox.util';
import {
	SUPPORT_ACCESS_GRANT_REQUIRED_ERROR,
	SupportAccessEvents,
} from '../constants/support-access.constants';
import { SupportAccessSessionStartedEvent } from '../events/support-access-session-started.event';
import {
	grantedImpersonation,
	impersonationCoverage,
} from '../queries/impersonation-grant.query';

export interface SupportAccessHookDependencies {
	orm: MikroORM;
}

const IMPERSONATED_USER_FIELD = 'userId';

export async function assertImpersonationGranted(
	context: AuthMiddlewareContext,
	{ orm }: SupportAccessHookDependencies
): Promise<void> {
	const userId = stringField(context.body, IMPERSONATED_USER_FIELD);
	if (!userId) return;
	const coverage = await impersonationCoverage(orm.em.fork(), userId);
	if (!grantedImpersonation(coverage)) {
		throw APIError.from('FORBIDDEN', SUPPORT_ACCESS_GRANT_REQUIRED_ERROR);
	}
}

export async function recordImpersonationStarted(
	context: AuthMiddlewareContext,
	{ orm }: SupportAccessHookDependencies
): Promise<void> {
	const userId = stringField(context.body, IMPERSONATED_USER_FIELD);
	const { session: staff, newSession: started } = context.context;
	if (!userId || !staff || !started) return;
	const manager = orm.em.fork();
	const grants =
		grantedImpersonation(await impersonationCoverage(manager, userId)) ?? [];
	const startedAt = started.session.createdAt.toISOString();
	await mapSequentially(
		grants.filter(({ noticeWithheld }) => !noticeWithheld),
		(grant) =>
			enqueueRealtimeOutboxEvent(
				manager,
				{
					topic: SupportAccessEvents.SESSION_STARTED,
					...new SupportAccessSessionStartedEvent(
						grant.grantId,
						grant.organizationId,
						started.session.id,
						staff.user.id,
						userId,
						startedAt
					),
				},
				noticeKey(
					SupportAccessEvents.SESSION_STARTED,
					started.session.id,
					grant.organizationId
				),
				grant.noticeDelaySeconds
			)
	);
}
