/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { RequestContext } from '@mikro-orm/core';
import { EntityManager, MikroORM } from '@mikro-orm/postgresql';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import {
	contractEndedForShare,
	reinstateContractEndedAccount,
	reinstateContractEndedSoleOwner,
} from '../../account-closure/queries/account-closure.query';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { TrackJobExecution } from '../../common/decorators/track-job-execution.decorator';
import { forEachConcurrently } from '../../common/utils/concurrency/for-each-concurrently.util';
import { TrackedJobs } from '../../common/utils/concurrency/tracked-jobs.util';
import { apiError } from '../../common/utils/error/api-error.util';
import {
	keysetPages,
	keysetRows,
} from '../../common/utils/pagination/keyset-pages.util';
import { CommittedEventPublisher } from '../../infra/database/services/committed-event-publisher.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	enqueueContractEndedNotice,
	enqueueContractReinstatedNotice,
	enqueueOrganizationSuspendedNotice,
} from '../../notification/utils/notice-outbox.util';
import { Snapshot } from '../../snapshot/entities/snapshot.entity';
import { SnapshotState } from '../../snapshot/enums/snapshot-state.enum';
import { UserEvents } from '../../user/constants/user-events.constants';
import { UserAuthorizationChangedEvent } from '../../user/events/user-authorization-changed.event';
import { UserBannedEvent } from '../../user/events/user-banned.event';
import { Workload } from '../../workload/entities/workload.entity';
import { WorkloadDesiredState } from '../../workload/enums/workload-desired-state.enum';
import { WorkloadOwnerKind } from '../../workload/enums/workload-owner-kind.enum';
import { WorkloadState } from '../../workload/enums/workload-state.enum';
import { OrganizationEvents } from '../constants/organization-events.constants';
import {
	ADMIN_LIFTED_SUSPENSION_KINDS,
	ORGANIZATION_SUSPENSION,
} from '../constants/organization-suspension.constants';
import type { OrganizationSuspensionDto } from '../dto/organization-suspension.dto';
import { OrganizationErrorCode } from '../enums/organization-error-code.enum';
import { OrganizationSuspensionKind } from '../enums/organization-suspension-kind.enum';
import { OrganizationAuthorizationChangedEvent } from '../events/organization-authorization-changed.event';
import type { OrganizationMembershipChangedEvent } from '../events/organization-membership-changed.event';
import { OrganizationSuspendedSnapshotDeactivatedEvent } from '../events/organization-suspended-snapshot-deactivated.event';
import { OrganizationSuspendedWorkloadStoppedEvent } from '../events/organization-suspended-workload-stopped.event';
import {
	activeSuspensionKinds,
	liftSuspensions,
	organizationsHoldingSuspension,
	organizationsWithExpiredSuspension,
	organizationsWronglyContractEnded,
	placeSuspensions,
	refreshSuspensions,
	type SuspensionPlacement,
} from '../queries/organization-suspension.query';
import { recordStoppedServices } from '../queries/suspension-stopped-service.query';
import { suspendedOnlyFor } from '../utils/organization-suspension.util';
import { OrganizationService } from './organization.service';
import { OrganizationOwnershipService } from './organization-ownership.service';

interface IdentifierRow {
	id: string;
}

interface OwnedResource {
	sql: string;
	parameters: readonly string[];
}

type StoppableWorkload = Pick<Workload, 'id' | 'ownerKind' | 'ownerId'>;

const STOPPABLE_WORKLOAD_FILTER = {
	desiredState: WorkloadDesiredState.STARTED,
	state: { $nin: [WorkloadState.ERROR, WorkloadState.BUILD_FAILED] },
};

const SUSPENDED_PAST_GRACE_SQL = `organization.suspended = true
	AND organization."deletedAt" IS NULL
	AND (organization."suspendedUntil" IS NULL OR organization."suspendedUntil" > CURRENT_TIMESTAMP)
	AND organization."suspendedAt" < CURRENT_TIMESTAMP - make_interval(hours => organization."suspensionCleanupGracePeriodHours")`;

const STARTED_WORKLOAD: OwnedResource = {
	sql: `SELECT 1
		FROM workload
		WHERE workload."organizationId" = organization.id
		  AND workload."desiredState" = ?::workload_desiredstate_enum
		  AND workload.state NOT IN (?::workload_state_enum, ?::workload_state_enum)`,
	parameters: [
		WorkloadDesiredState.STARTED,
		WorkloadState.ERROR,
		WorkloadState.BUILD_FAILED,
	],
};

const ACTIVE_SNAPSHOT: OwnedResource = {
	sql: `SELECT 1
		FROM snapshot
		WHERE snapshot."organizationId" = organization.id
		  AND snapshot.state = ?::snapshot_state_enum
		  AND snapshot.general = false`,
	parameters: [SnapshotState.ACTIVE],
};

@Injectable()
export class OrganizationSuspensionService extends TrackedJobs {
	protected readonly logger = new Logger(OrganizationSuspensionService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly orm: MikroORM,
		private readonly eventEmitter: EventEmitter2,
		private readonly committedEvents: CommittedEventPublisher,
		private readonly organizations: OrganizationService,
		private readonly ownership: OrganizationOwnershipService
	) {
		super();
	}

	async suspend(
		organizationId: string,
		suspension: OrganizationSuspensionDto
	): Promise<void> {
		await this.organizations.findOneOrFail(organizationId);
		const { reason, until, cleanupGracePeriodHours } = suspension;
		await this.entityManager.transactional(async (manager) => {
			await this.placeIn(
				manager,
				[organizationId],
				OrganizationSuspensionKind.MANUAL,
				{ terms: { reason, until, cleanupGracePeriodHours }, restart: true }
			);
			await enqueueOrganizationSuspendedNotice(manager, {
				organizationId,
				suspendedAt: await databaseNow(manager),
				reason,
				until: until ?? null,
			});
		});
	}

	async place(
		organizationIds: readonly string[],
		kind: OrganizationSuspensionKind,
		placement?: SuspensionPlacement
	): Promise<string[]> {
		if (organizationIds.length === 0) return [];
		return this.entityManager.transactional((manager) =>
			this.placeIn(manager, organizationIds, kind, placement)
		);
	}

	async placeIn(
		manager: EntityManager,
		organizationIds: readonly string[],
		kind: OrganizationSuspensionKind,
		placement?: SuspensionPlacement
	): Promise<string[]> {
		const placed = await placeSuspensions(
			manager,
			organizationIds,
			kind,
			placement
		);
		for (const organizationId of organizationIds) {
			this.emitAuthorizationChanged(organizationId);
		}
		return placed;
	}

	async lift(
		organizationIds: readonly string[],
		kind: OrganizationSuspensionKind
	): Promise<void> {
		if (organizationIds.length === 0) return;
		await this.entityManager.transactional((manager) =>
			this.liftIn(manager, organizationIds, kind)
		);
	}

	async liftIn(
		manager: EntityManager,
		organizationIds: readonly string[],
		kind: OrganizationSuspensionKind
	): Promise<string[]> {
		const lifted = await liftSuspensions(manager, organizationIds, [kind]);
		for (const organizationId of lifted) {
			this.emitAuthorizationChanged(organizationId);
		}
		return lifted;
	}

	async refreshExpiredSuspensions(): Promise<void> {
		for await (const organizationIds of keysetPages({
			limit: ORGANIZATION_SUSPENSION.RESOURCE_BATCH_SIZE,
			load: (after: string | null, limit) =>
				organizationsWithExpiredSuspension(
					this.entityManager.fork(),
					after,
					limit
				),
			keyOf: (organizationId) => organizationId,
		})) {
			await this.entityManager
				.fork()
				.transactional((manager) =>
					refreshSuspensions(manager, organizationIds)
				);
			for (const organizationId of organizationIds) {
				this.emitAuthorizationChanged(organizationId);
			}
		}
	}

	async unsuspend(organizationId: string): Promise<void> {
		await this.organizations.findOneOrFail(organizationId);
		const lifted = await this.entityManager.transactional(async (manager) => {
			const reinstated = await this.reinstateContractEnded(
				manager,
				organizationId
			);
			const changed = await liftSuspensions(
				manager,
				[organizationId],
				ADMIN_LIFTED_SUSPENSION_KINDS
			);
			const remaining = await activeSuspensionKinds(
				manager,
				organizationId,
				await databaseNow(manager)
			);
			if (
				changed.length === 0 &&
				reinstated.length === 0 &&
				remaining.length > 0
			) {
				throw new ConflictException(
					remaining.includes(OrganizationSuspensionKind.SANCTIONS)
						? apiError(
								OrganizationErrorCode.SUSPENSION_HELD_BY_SANCTIONS,
								'The organization is suspended for an open sanctions case. Decide the case under Admin, Sanctions cases to lift it.'
							)
						: apiError(
								OrganizationErrorCode.SUSPENSION_HELD_BY_PAYMENT_REVIEW,
								'The team wallet is suspended for fraud or unauthorized use. Lift the payment suspension instead, so that the escrow suspension ends too.'
							)
				);
			}
			return new Set([organizationId, ...reinstated]);
		});
		for (const liftedId of lifted) this.emitAuthorizationChanged(liftedId);
	}

	async reinstateContractEndedAccount(userId: string): Promise<boolean> {
		const lifted = await this.entityManager.transactional(async (manager) =>
			(await reinstateContractEndedAccount(manager, userId))
				? this.liftReinstated(manager, userId)
				: null
		);
		if (!lifted) return false;
		for (const organizationId of lifted) {
			this.emitAuthorizationChanged(organizationId);
		}
		return true;
	}

	async suspendContractEnded(userId: string): Promise<string[]> {
		const organizations =
			await this.ownership.findSoleOwnedOrganizations(userId);
		const organizationIds = organizations.map(({ id }) => id);
		if (organizationIds.length === 0) return organizationIds;
		const suspended = await this.entityManager.transactional(
			async (manager) => {
				const ended = await contractEndedForShare(manager, userId);
				if (!ended) return [];
				const placed = await placeSuspensions(
					manager,
					organizationIds,
					OrganizationSuspensionKind.CONTRACT_ENDED,
					{ terms: { cleanupGracePeriodHours: 0 } }
				);
				const suspendedAt = await databaseNow(manager);
				for (const { id, personal } of organizations) {
					if (personal || !placed.includes(id)) continue;
					await enqueueContractEndedNotice(manager, {
						organizationId: id,
						suspendedAt,
						deletedAfter: ended.exportUntil,
					});
				}
				return placed;
			}
		);
		for (const organizationId of suspended) {
			this.emitAuthorizationChanged(organizationId);
		}
		return organizationIds;
	}

	async onlyContractEnded(
		organizationIds: readonly string[]
	): Promise<boolean> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		for (const organizationId of organizationIds) {
			const kinds = await activeSuspensionKinds(manager, organizationId, now);
			if (
				!suspendedOnlyFor(kinds, [OrganizationSuspensionKind.CONTRACT_ENDED])
			) {
				return false;
			}
		}
		return true;
	}

	async liftStaleContractEnded(
		organizationIds: readonly string[] | null = null
	): Promise<void> {
		for await (const stale of keysetPages({
			limit: ORGANIZATION_SUSPENSION.RESOURCE_BATCH_SIZE,
			load: (after: string | null, limit) =>
				organizationsWronglyContractEnded(
					this.entityManager.fork(),
					organizationIds,
					after,
					limit
				),
			keyOf: (organizationId) => organizationId,
		})) {
			const lifted = await this.entityManager
				.fork()
				.transactional(async (manager) =>
					liftSuspensions(
						manager,
						await organizationsWronglyContractEnded(
							manager,
							stale,
							null,
							stale.length
						),
						[OrganizationSuspensionKind.CONTRACT_ENDED]
					)
				);
			for (const organizationId of lifted) {
				this.emitAuthorizationChanged(organizationId);
				this.logger.log(
					`Lifted the contract-ended suspension of organization ${organizationId}: no sole owner with an ended contract is left`
				);
			}
		}
	}

	@OnAsyncEvent({ event: OrganizationEvents.MEMBERSHIP_CHANGED })
	async handleMembershipChanged({
		organizationId,
	}: OrganizationMembershipChangedEvent): Promise<void> {
		await this.liftStaleContractEnded([organizationId]);
	}

	private async reinstateContractEnded(
		manager: EntityManager,
		organizationId: string
	): Promise<string[]> {
		const ended = await organizationsHoldingSuspension(
			manager,
			OrganizationSuspensionKind.CONTRACT_ENDED,
			[organizationId]
		);
		if (ended.length === 0) return [];
		const soleOwner = await reinstateContractEndedSoleOwner(
			manager,
			organizationId
		);
		return soleOwner ? this.liftReinstated(manager, soleOwner) : [];
	}

	private async liftReinstated(
		manager: EntityManager,
		userId: string
	): Promise<string[]> {
		const organizations =
			await this.ownership.findSoleOwnedOrganizations(userId);
		const lifted = await liftSuspensions(
			manager,
			organizations.map(({ id }) => id),
			[OrganizationSuspensionKind.CONTRACT_ENDED]
		);
		const reinstatedAt = await databaseNow(manager);
		for (const { id, personal } of organizations) {
			if (!personal && !lifted.includes(id)) continue;
			await enqueueContractReinstatedNotice(manager, {
				organizationId: id,
				personal,
				reinstatedAt,
			});
		}
		return lifted;
	}

	async liftOwnerBanSuspensions(userId: string): Promise<void> {
		await this.lift(
			await this.soleOwnedOrganizationIds(userId),
			OrganizationSuspensionKind.OWNER_BANNED
		);
	}

	@OnAsyncEvent({ event: UserEvents.BANNED })
	@TrackJobExecution()
	async handleUserBanned(event: UserBannedEvent): Promise<void> {
		this.eventEmitter.emit(
			UserEvents.AUTHORIZATION_CHANGED,
			new UserAuthorizationChangedEvent(event.userId)
		);
		const ownedIds = await this.soleOwnedOrganizationIds(event.userId);
		if (ownedIds.length === 0) return;
		await this.place(ownedIds, OrganizationSuspensionKind.OWNER_BANNED, {
			terms: { until: event.banExpires },
		});
		await RequestContext.create(this.orm.em, () =>
			this.stopWorkloadsOf(ownedIds)
		);
	}

	async stopSuspendedOrganizationWorkloads(): Promise<void> {
		await RequestContext.create(this.orm.em, () =>
			this.forEachSuspendedPage(STARTED_WORKLOAD, (organizationIds) =>
				this.stopWorkloadsOf(organizationIds)
			)
		);
	}

	async deactivateSuspendedOrganizationSnapshots(): Promise<void> {
		await RequestContext.create(this.orm.em, () =>
			this.forEachSuspendedPage(ACTIVE_SNAPSHOT, (organizationIds) =>
				this.deactivateSnapshotsOf(organizationIds)
			)
		);
	}

	private async soleOwnedOrganizationIds(userId: string): Promise<string[]> {
		return (await this.ownership.findSoleOwnedOrganizations(userId)).map(
			({ id }) => id
		);
	}

	private emitAuthorizationChanged(organizationId: string): void {
		this.committedEvents.publish(
			OrganizationEvents.AUTHORIZATION_CHANGED,
			new OrganizationAuthorizationChangedEvent(organizationId)
		);
	}

	private async stopWorkloadsOf(
		organizationIds: readonly string[]
	): Promise<void> {
		if (organizationIds.length === 0) return;

		for await (const workloads of keysetPages({
			limit: ORGANIZATION_SUSPENSION.RESOURCE_BATCH_SIZE,
			load: (after: string | null, limit): Promise<StoppableWorkload[]> =>
				this.entityManager.find(
					Workload,
					{
						organizationId: { $in: [...organizationIds] },
						...STOPPABLE_WORKLOAD_FILTER,
						...(after && { id: { $gt: after } }),
					},
					{
						fields: ['id', 'ownerKind', 'ownerId'],
						orderBy: { id: 'ASC' },
						limit,
					}
				),
			keyOf: ({ id }) => id,
		})) {
			await recordStoppedServices(this.entityManager, serviceIdsOf(workloads));
			await forEachConcurrently(
				groupedByOwner(workloads),
				ORGANIZATION_SUSPENSION.STOP_CONCURRENCY,
				(owned) => this.requestStops(owned)
			);
		}
	}

	private async requestStops(
		workloads: readonly StoppableWorkload[]
	): Promise<void> {
		for (const { id } of workloads) {
			await this.eventEmitter.emitAsync(
				OrganizationEvents.SUSPENDED_WORKLOAD_STOPPED,
				new OrganizationSuspendedWorkloadStoppedEvent(id)
			);
		}
	}

	private async deactivateSnapshotsOf(
		organizationIds: readonly string[]
	): Promise<void> {
		for await (const { id } of keysetRows({
			limit: ORGANIZATION_SUSPENSION.RESOURCE_BATCH_SIZE,
			load: (after: string | null, limit): Promise<Pick<Snapshot, 'id'>[]> =>
				this.entityManager.find(
					Snapshot,
					{
						organizationId: { $in: [...organizationIds] },
						state: SnapshotState.ACTIVE,
						general: false,
						...(after && { id: { $gt: after } }),
					},
					{ fields: ['id'], orderBy: { id: 'ASC' }, limit }
				),
			keyOf: (snapshot) => snapshot.id,
		})) {
			await this.eventEmitter.emitAsync(
				OrganizationEvents.SUSPENDED_SNAPSHOT_DEACTIVATED,
				new OrganizationSuspendedSnapshotDeactivatedEvent(id)
			);
		}
	}

	private async forEachSuspendedPage(
		{ sql, parameters }: OwnedResource,
		work: (organizationIds: readonly string[]) => Promise<void>
	): Promise<void> {
		for await (const rows of keysetPages({
			limit: ORGANIZATION_SUSPENSION.RESOURCE_BATCH_SIZE,
			load: (after: string | null, limit) =>
				this.entityManager.execute<IdentifierRow[]>(
					`SELECT organization.id
					 FROM organization
					 WHERE ${SUSPENDED_PAST_GRACE_SQL}
					   AND (?::uuid IS NULL OR organization.id > ?::uuid)
					   AND EXISTS (${sql})
					 ORDER BY organization.id
					 LIMIT ?`,
					[after, after, ...parameters, limit]
				),
			keyOf: ({ id }) => id,
		})) {
			await work(rows.map(({ id }) => id));
		}
	}
}

function serviceIdsOf(workloads: readonly StoppableWorkload[]): string[] {
	return [
		...new Set(
			workloads.flatMap(({ ownerKind, ownerId }) =>
				ownerKind === WorkloadOwnerKind.SERVICE ? [ownerId] : []
			)
		),
	];
}

function groupedByOwner(
	workloads: readonly StoppableWorkload[]
): StoppableWorkload[][] {
	return [
		...Map.groupBy(
			workloads,
			({ ownerKind, ownerId }) => `${ownerKind}:${ownerId}`
		).values(),
	];
}
