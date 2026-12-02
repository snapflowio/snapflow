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

export async function softDeleteOrganization<Options extends BetterAuthOptions>(
	context: OrganizationDeletionContext<Options>,
	eventEmitter: Pick<EventEmitter2, 'emitAsync'>,
	organizationId: string
): Promise<void> {
	await runWithTransaction(context.adapter, async () => {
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
	});
	await eventEmitter.emitAsync(
		OrganizationEvents.DELETED,
		new OrganizationDeletedEvent(organizationId)
	);
}

export async function softDeleteOrganizationLocked<
	Options extends BetterAuthOptions,
>(
	{
		entityManager,
		eventEmitter,
		ownership,
	}: LockedOrganizationDeletionDependencies,
	context: OrganizationDeletionContext<Options>,
	organizationId: string,
	assertNoLiveResources: (
		liveResources: readonly LiveOrganizationResource[]
	) => void
): Promise<void> {
	await entityManager.transactional(async (manager) => {
		await lockAdvisoryKey(
			manager,
			organizationId,
			ORGANIZATION_QUOTA_LOCK_NAMESPACE
		);
		assertNoLiveResources(
			await ownership.findLiveResources(organizationId, manager)
		);
		await softDeleteOrganization(context, eventEmitter, organizationId);
	});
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
