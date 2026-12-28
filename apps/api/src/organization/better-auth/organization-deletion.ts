/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { AuthContext, BetterAuthOptions } from '@better-auth/core';
import {
	getCurrentAdapter,
	runWithTransaction,
} from '@better-auth/core/context';
import type { DBTransactionAdapter } from '@better-auth/core/db/adapter';
import type { EntityManager } from '@mikro-orm/postgresql';
import type { EventEmitter2 } from '@nestjs/event-emitter';
import { DELETED_ORGANIZATION_SLUG_PREFIX } from '@snapflow/organization-access';
import { ORGANIZATION_QUOTA_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import { NotificationChannel } from '../../notification-channel/entities/notification-channel.entity';
import { WebhookEndpoint } from '../../webhook/entities/webhook-endpoint.entity';
import type { LiveOrganizationResource } from '../constants/live-organization-resource.constants';
import { OrganizationEvents } from '../constants/organization-events.constants';
import { OrganizationDeletedEvent } from '../events/organization-deleted.event';
import type { OrganizationOwnershipService } from '../services/organization-ownership.service';

type OrganizationDeletionContext<Options extends BetterAuthOptions> = Pick<
	AuthContext<Options>,
	'adapter' | 'internalAdapter'
>;

export interface LockedOrganizationDeletionDependencies {
	entityManager: EntityManager;
	eventEmitter: Pick<EventEmitter2, 'emitAsync'>;
	ownership: Pick<OrganizationOwnershipService, 'findLiveResources'>;
}

type AssertNoLiveResources = (
	liveResources: readonly LiveOrganizationResource[]
) => void;

const ORGANIZATION_MODEL = 'organization';
const SESSION_MODEL = 'session';
const ACTIVE_ORGANIZATION_FIELD = 'activeOrganizationId';
const ORGANIZATION_SESSION_BATCH_SIZE = 100;
const ORGANIZATION_ACCESS_MODELS = [
	{ model: 'member', field: 'organizationId' },
	{ model: 'invitation', field: 'organizationId' },
	{ model: 'organizationRole', field: 'organizationId' },
	{ model: 'apikey', field: 'referenceId' },
] as const;

function deletedOrganizationSlug(organizationId: string): string {
	return `${DELETED_ORGANIZATION_SLUG_PREFIX}${organizationId}`;
}

async function markOrganizationDeleted<Options extends BetterAuthOptions>(
	context: OrganizationDeletionContext<Options>,
	organizationId: string
): Promise<void> {
	const adapter = await getCurrentAdapter(context.adapter);
	await adapter.update({
		model: ORGANIZATION_MODEL,
		where: [{ field: 'id', value: organizationId }],
		update: {
			deletedAt: new Date(),
			slug: deletedOrganizationSlug(organizationId),
		},
	});
	for (const { model, field } of ORGANIZATION_ACCESS_MODELS) {
		await adapter.deleteMany({
			model,
			where: [{ field, value: organizationId }],
		});
	}
	await clearActiveOrganization(context, adapter, organizationId);
}

async function announceOrganizationsDeleted(
	eventEmitter: Pick<EventEmitter2, 'emitAsync'>,
	organizationIds: readonly string[]
): Promise<void> {
	for (const organizationId of organizationIds) {
		await eventEmitter.emitAsync(
			OrganizationEvents.DELETED,
			new OrganizationDeletedEvent(organizationId)
		);
	}
}

export async function softDeleteOrganization<Options extends BetterAuthOptions>(
	context: OrganizationDeletionContext<Options>,
	eventEmitter: Pick<EventEmitter2, 'emitAsync'>,
	organizationId: string
): Promise<void> {
	await runWithTransaction(context.adapter, () =>
		markOrganizationDeleted(context, organizationId)
	);
	await announceOrganizationsDeleted(eventEmitter, [organizationId]);
}

export async function softDeleteOrganizationsLocked<
	Options extends BetterAuthOptions,
>(
	{
		entityManager,
		eventEmitter,
		ownership,
	}: LockedOrganizationDeletionDependencies,
	context: OrganizationDeletionContext<Options>,
	organizationIds: readonly string[],
	assertNoLiveResources: AssertNoLiveResources,
	inSameCommit?: () => Promise<void>
): Promise<void> {
	const ordered = [...new Set(organizationIds)].sort();
	await entityManager.transactional(async (manager) => {
		for (const organizationId of ordered) {
			await lockAdvisoryKey(
				manager,
				organizationId,
				ORGANIZATION_QUOTA_LOCK_NAMESPACE
			);
			assertNoLiveResources(
				await ownership.findLiveResources(organizationId, manager)
			);
			await manager.nativeDelete(NotificationChannel, { organizationId });
			await manager.nativeDelete(WebhookEndpoint, { organizationId });
		}
		await runWithTransaction(context.adapter, async () => {
			for (const organizationId of ordered) {
				await markOrganizationDeleted(context, organizationId);
			}
			await inSameCommit?.();
		});
		await announceOrganizationsDeleted(eventEmitter, ordered);
	});
}

export function softDeleteOrganizationLocked<Options extends BetterAuthOptions>(
	dependencies: LockedOrganizationDeletionDependencies,
	context: OrganizationDeletionContext<Options>,
	organizationId: string,
	assertNoLiveResources: AssertNoLiveResources
): Promise<void> {
	return softDeleteOrganizationsLocked(
		dependencies,
		context,
		[organizationId],
		assertNoLiveResources
	);
}

async function clearActiveOrganization<Options extends BetterAuthOptions>(
	context: OrganizationDeletionContext<Options>,
	adapter: DBTransactionAdapter<Options>,
	organizationId: string
): Promise<void> {
	let sessions: { token: string }[];
	do {
		sessions = await adapter.findMany<{ token: string }>({
			model: SESSION_MODEL,
			where: [{ field: ACTIVE_ORGANIZATION_FIELD, value: organizationId }],
			limit: ORGANIZATION_SESSION_BATCH_SIZE,
		});
		for (const { token } of sessions) {
			await context.internalAdapter.updateSession(token, {
				[ACTIVE_ORGANIZATION_FIELD]: null,
			});
		}
	} while (sessions.length === ORGANIZATION_SESSION_BATCH_SIZE);
}
