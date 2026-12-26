/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { allConditions } from '../../common/utils/pagination/filter-conditions.util';
import { containsPattern } from '../../common/utils/pagination/like-pattern.util';
import { uuidColumnsContaining } from '../../common/utils/pagination/uuid-search.util';
import type { ListQuotaIncreaseRequestsQueryDto } from '../dto/quota-increase-request.dto';
import type { OrganizationQuotaIncreaseRequest } from '../entities/organization-quota-increase-request.entity';
import { ownerNameContaining } from '../utils/organization-search.util';

const SEARCH_COLUMNS = ['id', 'organizationId'] as const;

export function quotaIncreaseRequestFilter(
	query: ListQuotaIncreaseRequestsQueryDto
): FilterQuery<OrganizationQuotaIncreaseRequest> {
	const conditions: FilterQuery<OrganizationQuotaIncreaseRequest>[] = [];
	const search = query.query?.trim();
	if (search) {
		conditions.push({
			$or: [
				...uuidColumnsContaining(SEARCH_COLUMNS, search).$or,
				ownerNameContaining(search),
				{ useCase: { $ilike: containsPattern(search) } },
			],
		});
	}
	if (query.status) {
		conditions.push({ status: query.status });
	}
	return allConditions(conditions);
}
