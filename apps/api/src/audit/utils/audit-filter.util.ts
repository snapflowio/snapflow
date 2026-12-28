/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FilterQuery } from '@mikro-orm/core';
import { AuditOrigin } from '@snapflow/schemas/audit/enums/audit-origin.enum';
import { allConditions } from '../../common/utils/pagination/filter-conditions.util';
import {
	containsPattern,
	prefixPattern,
} from '../../common/utils/pagination/like-pattern.util';
import { createRangeFilter } from '../../common/utils/pagination/range-filter.util';
import { customerVisibleAudit } from '../../support-access/queries/customer-visible-audit.query';
import {
	AUDIT_ACTOR_TYPE,
	AUDIT_CREDENTIAL_TYPE,
} from '../constants/audit-principal.constants';
import type { ListAuditLogsQueryDto } from '../dto/list-audit-logs-query.dto';
import type { AuditLog } from '../entities/audit-log.entity';

export type AuditLogFilter = Omit<ListAuditLogsQueryDto, 'cursor' | 'limit'>;

const SDK_SOURCE = { $like: prefixPattern('sdk') };
const SEARCH_WORD_SEPARATOR = /\s+/;

const NOT_FROM_SDK: FilterQuery<AuditLog> = {
	$or: [{ source: null }, { $not: { source: SDK_SOURCE } }],
};

const ORIGIN_CONDITIONS = {
	[AuditOrigin.DASHBOARD]: {
		$and: [
			{
				actorType: AUDIT_ACTOR_TYPE.HUMAN,
				credentialType: { $ne: AUDIT_CREDENTIAL_TYPE.API_KEY },
				staffAction: false,
			},
			NOT_FROM_SDK,
		],
	},
	[AuditOrigin.API_KEY]: {
		$and: [
			{
				actorType: AUDIT_ACTOR_TYPE.HUMAN,
				credentialType: AUDIT_CREDENTIAL_TYPE.API_KEY,
			},
			NOT_FROM_SDK,
		],
	},
	[AuditOrigin.SDK]: {
		actorType: AUDIT_ACTOR_TYPE.HUMAN,
		source: SDK_SOURCE,
	},
	[AuditOrigin.MACHINE]: {
		actorType: { $in: [AUDIT_ACTOR_TYPE.MACHINE, AUDIT_ACTOR_TYPE.EDGE] },
	},
	[AuditOrigin.SYSTEM]: { actorType: AUDIT_ACTOR_TYPE.SYSTEM },
	[AuditOrigin.STAFF_ACCESS]: {
		$or: [{ staffAction: true }, { impersonatedBy: { $ne: null } }],
	},
} as const satisfies Record<AuditOrigin, FilterQuery<AuditLog>>;

function matchesWord(word: string): FilterQuery<AuditLog> {
	const pattern = { $ilike: containsPattern(word) };
	return {
		$or: [
			{ action: pattern },
			{ targetType: pattern },
			{ targetId: pattern },
			{
				staffAction: false,
				$or: [
					{ actorDisplayName: pattern },
					{ actorEmail: pattern },
					{ actorId: pattern },
					{ errorMessage: pattern },
				],
			},
		],
	};
}

export function auditLogConditions(
	organizationId: string,
	filter: AuditLogFilter
): FilterQuery<AuditLog> {
	const conditions: FilterQuery<AuditLog>[] = [
		{ organizationId },
		customerVisibleAudit(),
	];
	const createdAt = createRangeFilter(filter.from, filter.to);
	if (createdAt) conditions.push({ createdAt });
	if (filter.actorIds?.length) {
		conditions.push({
			staffAction: false,
			actorId: { $in: filter.actorIds },
		});
	}
	if (filter.credentialIds?.length) {
		conditions.push({
			staffAction: false,
			credentialId: { $in: filter.credentialIds },
		});
	}
	if (filter.targetTypes?.length) {
		conditions.push({ targetType: { $in: filter.targetTypes } });
	}
	if (filter.origins?.length) {
		conditions.push({
			$or: filter.origins.map((origin) => ORIGIN_CONDITIONS[origin]),
		});
	}
	const search = filter.query?.trim();
	if (search) {
		conditions.push(...search.split(SEARCH_WORD_SEPARATOR).map(matchesWord));
	}
	return allConditions(conditions);
}
