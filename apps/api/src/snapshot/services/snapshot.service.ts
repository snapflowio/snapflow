/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type FilterQuery, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { SortDirection } from '@snapflow/schemas/common/enums/sort-direction.enum';
import type { LogQuery } from '@snapflow/schemas/log/schemas/log-query.schema';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { apiError } from '../../common/utils/error/api-error.util';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import { isValidUuid } from '../../common/utils/uuid.util';
import type { LogLinesDto } from '../../log/dto/log-line.dto';
import { LogReaderService } from '../../log/services/log-reader.service';
import { WorkloadEvents } from '../../workload/constants/workload-events.constants';
import { WorkloadCreatedEvent } from '../../workload/events/workload-created.event';
import { SNAPSHOT_REMOVABLE_STATES } from '../constants/snapshot.constants';
import { Snapshot } from '../entities/snapshot.entity';
import { SnapshotErrorCode } from '../enums/snapshot-error-code.enum';
import { SnapshotSortField } from '../enums/snapshot-sort-field.enum';
import { SnapshotState } from '../enums/snapshot-state.enum';
import { SnapshotNotFoundException } from '../exceptions/snapshot-not-found.exception';
import { touchSnapshotLastUsed } from '../queries/snapshot-last-used.query';
import { SnapshotRepository } from '../repositories/snapshot.repository';

const DEFAULT_SNAPSHOT_PAGE_SIZE = 10;
const SNAPSHOT_SORT_PROPERTIES = {
	[SnapshotSortField.NAME]: 'name',
	[SnapshotSortField.STATE]: 'state',
	[SnapshotSortField.LAST_USED_AT]: 'lastUsedAt',
	[SnapshotSortField.CREATED_AT]: 'createdAt',
} as const satisfies Record<SnapshotSortField, keyof Snapshot>;

type SnapshotListFilters = Readonly<{ name?: string }>;
type SnapshotListSort = Readonly<{
	field?: SnapshotSortField;
	direction?: SortDirection;
}>;

@Injectable()
export class SnapshotService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly snapshotRepository: SnapshotRepository,
		private readonly logReader: LogReaderService
	) {}

	async removeSnapshot(snapshotId: string): Promise<void> {
		const snapshot = await this.getSnapshot(snapshotId);
		if (snapshot.general) {
			throw new ForbiddenException(
				apiError(
					SnapshotErrorCode.GENERAL_UNDELETABLE,
					'General snapshots are shared by all organizations and cannot be deleted.'
				)
			);
		}

		await this.snapshotRepository.update(snapshotId, {
			updateData: { state: SnapshotState.REMOVING },
			from: SNAPSHOT_REMOVABLE_STATES,
		});
	}

	async getAllSnapshots(
		organizationId: string,
		limit = DEFAULT_SNAPSHOT_PAGE_SIZE,
		cursor?: string,
		filters?: SnapshotListFilters,
		sort?: SnapshotListSort
	): Promise<CursorPage<Snapshot>> {
		const name = filters?.name;
		const sortField = sort?.field ?? SnapshotSortField.LAST_USED_AT;
		const sortDirection = sort?.direction ?? SortDirection.DESC;
		const nameFilter: FilterQuery<Snapshot> = name
			? { name: { $ilike: containsPattern(name) } }
			: {};

		const page = await findCursorPage(this.entityManager, Snapshot, {
			where: {
				$or: [
					{ ...nameFilter, organizationId },
					{ ...nameFilter, general: true },
				],
			},
			orderBy: {
				general: QueryOrder.ASC,
				[SNAPSHOT_SORT_PROPERTIES[sortField]]:
					sortDirection === SortDirection.ASC
						? QueryOrder.ASC_NULLS_LAST
						: QueryOrder.DESC_NULLS_LAST,
				...(sortField !== SnapshotSortField.CREATED_AT && {
					createdAt: QueryOrder.DESC,
				}),
				id: QueryOrder.DESC,
			},
			limit,
			cursor,
		});

		return page;
	}

	async getSnapshot(snapshotId: string): Promise<Snapshot> {
		const snapshot = await this.entityManager.findOne(Snapshot, {
			id: snapshotId,
		});
		if (!snapshot) {
			throw new SnapshotNotFoundException(snapshotId);
		}
		return snapshot;
	}

	async findAccessibleSnapshot(
		snapshotIdOrName: string,
		organizationId: string
	): Promise<Snapshot> {
		const where: FilterQuery<Snapshot>[] = [
			{ name: snapshotIdOrName, organizationId },
			{ name: snapshotIdOrName, general: true },
		];
		if (isValidUuid(snapshotIdOrName)) {
			where.push({ id: snapshotIdOrName });
		}

		const snapshot = await this.entityManager.findOne(
			Snapshot,
			{ $or: where },
			{ orderBy: { general: QueryOrder.ASC } }
		);
		if (!snapshot) {
			throw new SnapshotNotFoundException(snapshotIdOrName);
		}

		return snapshot;
	}

	async findSnapshotByName(
		snapshotName: string,
		organizationId: string
	): Promise<Snapshot | null> {
		const own = await this.entityManager.findOne(Snapshot, {
			name: snapshotName,
			organizationId,
		});
		return (
			own ??
			this.entityManager.findOne(
				Snapshot,
				{ name: snapshotName, general: true },
				{ orderBy: { createdAt: QueryOrder.ASC, id: QueryOrder.ASC } }
			)
		);
	}

	async getSnapshotByName(
		snapshotName: string,
		organizationId: string
	): Promise<Snapshot> {
		const snapshot = await this.findSnapshotByName(
			snapshotName,
			organizationId
		);
		if (snapshot) return snapshot;
		throw new SnapshotNotFoundException(snapshotName);
	}

	setSnapshotGeneralStatus(
		snapshotId: string,
		general: boolean
	): Promise<Snapshot> {
		return this.snapshotRepository.update(snapshotId, {
			updateData: { general },
		});
	}

	async getBuildLogs(
		snapshotId: string,
		query: LogQuery
	): Promise<LogLinesDto> {
		const snapshot = await this.getSnapshot(snapshotId);
		if (!snapshot.buildInfo) {
			throw new NotFoundException(
				apiError(
					SnapshotErrorCode.BUILD_INFO_NOT_FOUND,
					`Snapshot ${snapshotId} was not built from build info, so it has no build logs.`
				)
			);
		}
		return this.logReader.readBuild(snapshot.buildInfo.snapshotRef, query);
	}

	@OnEvent(WorkloadEvents.CREATED)
	@IsolatedEntityManagerContext()
	async handleWorkloadCreatedEvent(event: WorkloadCreatedEvent): Promise<void> {
		const {
			snapshot: snapshotName,
			organizationId,
			createdAt,
		} = event.workload;
		if (!snapshotName) {
			return;
		}
		await touchSnapshotLastUsed(this.entityManager, {
			snapshotName,
			organizationId,
			usedAt: createdAt,
		});
	}
}
