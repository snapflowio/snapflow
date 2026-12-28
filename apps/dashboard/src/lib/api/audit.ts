/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { getAuditLogsInfiniteOptions } from '@snapflow/api-client/svelte-query';
import type { AuditOrigin } from '@snapflow/schemas/audit/enums/audit-origin.enum';
import type { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';

const AUDIT_PAGE_SIZE = 100;

export interface AuditLogsQuery {
	from: string;
	to: string;
	actorIds: readonly string[];
	credentialIds: readonly string[];
	targetTypes: readonly AuditTarget[];
	origins: readonly AuditOrigin[];
	query: string;
}

function filterValues<TValue>(values: readonly TValue[]): TValue[] | undefined {
	return values.length > 0 ? [...values] : undefined;
}

function toIsoDate(value: string): string | undefined {
	return value ? new Date(value).toISOString() : undefined;
}

export function auditLogsInfiniteQueryOptions({
	from,
	to,
	query,
	...filters
}: AuditLogsQuery) {
	const search = {
		actorIds: filterValues(filters.actorIds),
		credentialIds: filterValues(filters.credentialIds),
		targetTypes: filterValues(filters.targetTypes),
		origins: filterValues(filters.origins),
		query: query || undefined,
	};
	return getAuditLogsInfiniteOptions({
		query: {
			...search,
			limit: AUDIT_PAGE_SIZE,
			from: toIsoDate(from),
			to: toIsoDate(to),
		},
	});
}
