/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { containsPattern } from '../../../common/utils/pagination/like-pattern.util';
import {
	decodeTimestampIdCursor,
	encodeTimestampIdCursor,
} from '../../../common/utils/pagination/timestamp-id-cursor.util';
import {
	type AdminEarningsReductionPageDto,
	type AdminHostKeyListDto,
	type ListAdminEarningsReductionsQueryDto,
	toAdminEarningsReductionDto,
	toAdminHostKeyListDto,
} from '../../dto/earnings/admin-earnings-reduction.dto';
import { adminEarningsReductions } from '../../queries/earnings/admin-earnings-reductions.query';
import { organizationHostKeys } from '../../queries/host-keys.query';

const NEXT_PAGE_PROBE_ROWS = 1;

@Injectable()
export class EarningsReductionDirectoryService {
	constructor(private readonly entityManager: EntityManager) {}

	async list(
		query: ListAdminEarningsReductionsQueryDto
	): Promise<AdminEarningsReductionPageDto> {
		const rows = await adminEarningsReductions(
			this.entityManager.fork(),
			{
				cursor: query.cursor ? decodeTimestampIdCursor(query.cursor) : null,
				statuses: query.statuses,
				reasons: query.reasons,
				search: query.query
					? { pattern: containsPattern(query.query), exact: query.query }
					: undefined,
			},
			query.limit + NEXT_PAGE_PROBE_ROWS
		);
		const items = rows.slice(0, query.limit);
		const last = items.at(-1);
		return {
			items: items.map(toAdminEarningsReductionDto),
			nextCursor:
				rows.length > query.limit && last
					? encodeTimestampIdCursor({
							timestamp: new Date(last.createdAt),
							id: last.id,
						})
					: null,
		};
	}

	async hostKeys(organizationId: string): Promise<AdminHostKeyListDto> {
		return toAdminHostKeyListDto(
			await organizationHostKeys(this.entityManager.fork(), organizationId)
		);
	}
}
