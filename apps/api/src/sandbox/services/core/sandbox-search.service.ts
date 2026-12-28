/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { BadRequestException, Injectable } from '@nestjs/common';
import { SortDirection } from '@snapflow/schemas/common/enums/sort-direction.enum';
import { z } from 'zod';
import { CommonErrorCode } from '../../../common/enums/common-error-code.enum';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import {
	apiError,
	commonApiError,
} from '../../../common/utils/error/api-error.util';
import { prefixPattern } from '../../../common/utils/pagination/like-pattern.util';
import {
	constrainedContinents,
	constrainedCountries,
	parseLocationConstraint,
} from '../../../location/utils/location-constraint.util';
import { projectEnvironments } from '../../../organization/queries/project-location.query';
import {
	MemberAccessService,
	type ReachableEnvironments,
} from '../../../organization/services/member-access.service';
import { WorkloadDesiredState } from '../../../workload/enums/workload-desired-state.enum';
import { WorkloadState } from '../../../workload/enums/workload-state.enum';
import type { ListSandboxesQueryDto } from '../../dto/list-sandboxes-query.dto';
import { toSandboxDto } from '../../dto/sandbox.dto';
import type { ListSandboxesResponseDto } from '../../dto/sandbox-list-item.dto';
import { Sandbox } from '../../entities/sandbox.entity';
import { SandboxErrorCode } from '../../enums/sandbox-error-code.enum';
import { SandboxListSortField } from '../../enums/sandbox-list-sort-field.enum';

const SANDBOX_ALIAS = 'sandbox';
const WORKLOAD_ALIAS = 'workload';
const LAST_ACTIVITY_ALIAS = 'lastActivity';
const SANDBOX_ID_COLUMN = 'sandbox.id';
const LAST_ACTIVITY_COLUMN = 'lastActivity.lastActivityAt';
const CURSOR_ENCODING = 'base64';
const LABELS_FILTER_SCHEMA = z.record(z.string(), z.string());
const ERROR_STATES: readonly WorkloadState[] = [
	WorkloadState.ERROR,
	WorkloadState.BUILD_FAILED,
];

const SORT_COLUMNS = {
	[SandboxListSortField.NAME]: 'sandbox.name',
	[SandboxListSortField.CPU]: 'workload.cpu',
	[SandboxListSortField.MEMORY]: 'workload.mem',
	[SandboxListSortField.DISK]: 'workload.disk',
	[SandboxListSortField.LAST_ACTIVITY_AT]: LAST_ACTIVITY_COLUMN,
	[SandboxListSortField.CREATED_AT]: 'sandbox.createdAt',
} as const satisfies Record<SandboxListSortField, string>;

const SORT_ORDERS = {
	[SortDirection.ASC]: QueryOrder.ASC,
	[SortDirection.DESC]: QueryOrder.DESC,
} as const satisfies Record<SortDirection, QueryOrder>;

function sandboxQuery(manager: EntityManager) {
	return manager
		.createQueryBuilder(Sandbox, SANDBOX_ALIAS)
		.joinAndSelect('sandbox.workload', WORKLOAD_ALIAS)
		.leftJoinAndSelect('workload.lastActivityAt', LAST_ACTIVITY_ALIAS)
		.leftJoinAndSelect('workload.buildInfo', 'buildInfo');
}

type SandboxQuery = ReturnType<typeof sandboxQuery>;

const SORT_VALUE_SCHEMAS = {
	[SandboxListSortField.NAME]: z.string(),
	[SandboxListSortField.CPU]: z.number(),
	[SandboxListSortField.MEMORY]: z.number(),
	[SandboxListSortField.DISK]: z.number(),
	[SandboxListSortField.LAST_ACTIVITY_AT]: z.iso.datetime(),
	[SandboxListSortField.CREATED_AT]: z.iso.datetime(),
} as const satisfies Record<SandboxListSortField, z.ZodType>;

const SANDBOX_CURSOR_SCHEMA = z.object({
	sort: z.enum(SandboxListSortField),
	order: z.enum(SortDirection),
	sortValue: z.union([z.string(), z.number()]),
	id: z.string(),
});

type SandboxCursor = z.infer<typeof SANDBOX_CURSOR_SCHEMA>;
type CursorSortValue = SandboxCursor['sortValue'];

@Injectable()
export class SandboxSearchService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly memberAccess: MemberAccessService
	) {}

	async search(
		authContext: OrganizationAuthContext,
		query: ListSandboxesQueryDto
	): Promise<ListSandboxesResponseDto> {
		const { organizationId } = authContext;
		const reachable =
			await this.memberAccess.reachableEnvironments(authContext);
		const sortColumn = SORT_COLUMNS[query.sort];
		const sortOrder = SORT_ORDERS[query.order];
		const qb = sandboxQuery(this.entityManager).where({
			organizationId,
			'workload.organizationId': organizationId,
		});
		if (reachable) applyReach(qb, reachable);
		await this.applyPlaceFilters(qb, organizationId, query);
		applyIdentityFilters(qb, query);
		applyResourceFilters(qb, query);
		applyTimeFilters(qb, query);
		applyStateFilter(qb, query);
		if (query.cursor) {
			const { sortValue, id } = decodeCursor(query.cursor, query);
			const comparison = sortOrder === QueryOrder.ASC ? '$gt' : '$lt';
			qb.andWhere({
				$or: [
					{ [sortColumn]: { [comparison]: sortValue } },
					{
						[sortColumn]: sortValue,
						[SANDBOX_ID_COLUMN]: { [comparison]: id },
					},
				],
			});
		}
		qb.orderBy({ [sortColumn]: sortOrder, [SANDBOX_ID_COLUMN]: sortOrder });
		qb.limit(query.limit + 1);

		const rows = await qb.getResultList();
		const items = rows.slice(0, query.limit);
		const last = items.at(-1);
		return {
			items: items.map((sandbox) => toSandboxDto(sandbox)),
			nextCursor:
				rows.length > query.limit && last ? encodeCursor(last, query) : null,
		};
	}

	private async applyPlaceFilters(
		qb: SandboxQuery,
		organizationId: string,
		{ environmentId, projectId, outsideProjects }: ListSandboxesQueryDto
	): Promise<void> {
		if (environmentId) qb.andWhere({ environmentId });
		if (outsideProjects) qb.andWhere({ environmentId: null });
		if (!projectId) return;
		const environments = await projectEnvironments(
			this.entityManager,
			organizationId,
			[projectId]
		);
		qb.andWhere({
			environmentId: {
				$in: environments.map((environment) => environment.environmentId),
			},
		});
	}
}

function applyReach(
	qb: SandboxQuery,
	{ environmentIds, outsideProjects }: ReachableEnvironments
): void {
	qb.andWhere({
		$or: [
			{ environmentId: { $in: environmentIds } },
			...(outsideProjects ? [{ environmentId: null }] : []),
		],
	});
}

function applyIdentityFilters(
	qb: SandboxQuery,
	query: ListSandboxesQueryDto
): void {
	const labels = parseLabels(query.labels);
	if (query.id) qb.andWhere({ id: { $ilike: prefixPattern(query.id) } });
	if (query.name) qb.andWhere({ name: { $ilike: prefixPattern(query.name) } });
	if (labels) qb.andWhere({ labels: { $contains: labels } });
	if (query.snapshots?.length) {
		qb.andWhere({ 'workload.snapshot': { $in: query.snapshots } });
	}
	if (query.locations?.length) {
		const constraints = query.locations.map(parseLocationConstraint);
		qb.andWhere({
			$or: [
				{ 'workload.country': { $in: constrainedCountries(constraints) } },
				{ 'workload.continent': { $in: constrainedContinents(constraints) } },
			],
		});
	}
	if (query.isRecoverable !== undefined) {
		qb.andWhere({ 'workload.recoverable': query.isRecoverable });
	}
}

function applyResourceFilters(
	qb: SandboxQuery,
	query: ListSandboxesQueryDto
): void {
	if (query.minCpu !== undefined)
		qb.andWhere({ 'workload.cpu': { $gte: query.minCpu } });
	if (query.maxCpu !== undefined)
		qb.andWhere({ 'workload.cpu': { $lte: query.maxCpu } });
	if (query.minMemoryGiB !== undefined) {
		qb.andWhere({ 'workload.mem': { $gte: query.minMemoryGiB } });
	}
	if (query.maxMemoryGiB !== undefined) {
		qb.andWhere({ 'workload.mem': { $lte: query.maxMemoryGiB } });
	}
	if (query.minDiskGiB !== undefined) {
		qb.andWhere({ 'workload.disk': { $gte: query.minDiskGiB } });
	}
	if (query.maxDiskGiB !== undefined) {
		qb.andWhere({ 'workload.disk': { $lte: query.maxDiskGiB } });
	}
}

function applyTimeFilters(
	qb: SandboxQuery,
	query: ListSandboxesQueryDto
): void {
	if (query.createdAtAfter) {
		qb.andWhere({ createdAt: { $gte: query.createdAtAfter } });
	}
	if (query.createdAtBefore) {
		qb.andWhere({ createdAt: { $lte: query.createdAtBefore } });
	}
	if (query.lastEventAfter) {
		qb.andWhere({ [LAST_ACTIVITY_COLUMN]: { $gte: query.lastEventAfter } });
	}
	if (query.lastEventBefore) {
		qb.andWhere({ [LAST_ACTIVITY_COLUMN]: { $lte: query.lastEventBefore } });
	}
}

function applyStateFilter(qb: SandboxQuery, query: ListSandboxesQueryDto) {
	const states = (query.states ?? Object.values(WorkloadState)).filter(
		(state) => state !== WorkloadState.DESTROYED
	);
	const healthyStates = states.filter((state) => !ERROR_STATES.includes(state));
	const errorStates = states.filter((state) => ERROR_STATES.includes(state));
	const alternatives = [
		...(healthyStates.length > 0
			? [{ 'workload.state': { $in: healthyStates } }]
			: []),
		...(errorStates.length > 0
			? [
					{
						'workload.state': { $in: errorStates },
						...(query.includeErroredDeleted
							? {}
							: {
									'workload.desiredState': {
										$ne: WorkloadDesiredState.DESTROYED,
									},
								}),
					},
				]
			: []),
	];
	if (alternatives.length > 0) qb.andWhere({ $or: alternatives });
}

function parseLabels(
	labels: ListSandboxesQueryDto['labels']
): Record<string, string> | undefined {
	if (!labels) return undefined;
	try {
		return LABELS_FILTER_SCHEMA.parse(JSON.parse(labels));
	} catch {
		throw new BadRequestException(
			apiError(
				SandboxErrorCode.LABELS_INVALID,
				'The labels filter must be a JSON object of string values such as {"team":"web"}.'
			)
		);
	}
}

function sortValueOf(
	sandbox: Sandbox,
	field: SandboxListSortField
): CursorSortValue {
	switch (field) {
		case SandboxListSortField.NAME:
			return sandbox.name;
		case SandboxListSortField.CPU:
			return sandbox.workload.cpu;
		case SandboxListSortField.MEMORY:
			return sandbox.workload.mem;
		case SandboxListSortField.DISK:
			return sandbox.workload.disk;
		case SandboxListSortField.LAST_ACTIVITY_AT:
			return joinedLastActivityAt(sandbox).toISOString();
		case SandboxListSortField.CREATED_AT:
			return sandbox.createdAt.toISOString();
	}
}

function joinedLastActivityAt({ workload }: Sandbox): Date {
	if (!workload.lastActivityAt) {
		throw new Error(
			`Sandbox ${workload.id} was listed without its last activity`
		);
	}
	return workload.lastActivityAt.lastActivityAt;
}

function encodeCursor(
	sandbox: Sandbox,
	{ sort, order }: Pick<ListSandboxesQueryDto, 'sort' | 'order'>
): string {
	const cursor: SandboxCursor = {
		sort,
		order,
		sortValue: sortValueOf(sandbox, sort),
		id: sandbox.id,
	};
	return Buffer.from(JSON.stringify(cursor)).toString(CURSOR_ENCODING);
}

function decodeCursor(
	cursor: string,
	{ sort, order }: Pick<ListSandboxesQueryDto, 'sort' | 'order'>
): SandboxCursor {
	let decoded: SandboxCursor;
	try {
		decoded = SANDBOX_CURSOR_SCHEMA.parse(
			JSON.parse(Buffer.from(cursor, CURSOR_ENCODING).toString())
		);
	} catch {
		throw new BadRequestException(
			commonApiError(CommonErrorCode.CURSOR_INVALID)
		);
	}
	if (
		decoded.sort !== sort ||
		decoded.order !== order ||
		!SORT_VALUE_SCHEMAS[sort].safeParse(decoded.sortValue).success
	) {
		throw new BadRequestException(
			commonApiError(CommonErrorCode.CURSOR_INVALID)
		);
	}
	return decoded;
}
