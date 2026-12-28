/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { SupportAccessGrant } from '../entities/support-access-grant.entity';
import { SupportAccessGrantKind } from '../enums/support-access-grant-kind.enum';

export type ImpersonationGrant = Pick<
	SupportAccessGrant,
	'organizationId' | 'kind' | 'noticeWithheld'
> & {
	grantId: string;
	noticeDelaySeconds: number;
};

export type ImpersonationCoverage = Pick<SupportAccessGrant, 'organizationId'> &
	(
		| ({ grantId: string } & Omit<ImpersonationGrant, 'organizationId'>)
		| { grantId: null }
	);

const IMPERSONATION_COVERAGE_SQL = `
	SELECT member."organizationId" AS "organizationId",
	       active_grant.id AS "grantId",
	       active_grant.kind AS kind,
	       active_grant."noticeWithheld" AS "noticeWithheld",
	       GREATEST(0, CEIL(EXTRACT(EPOCH FROM (
	         COALESCE(active_grant."notifyAfter", now()) - now()
	       ))))::int AS "noticeDelaySeconds"
	FROM member
	LEFT JOIN LATERAL (
	  SELECT support_grant.id, support_grant.kind, support_grant."noticeWithheld", support_grant."notifyAfter"
	  FROM support_access_grant support_grant
	  WHERE support_grant."organizationId" = member."organizationId"
	    AND support_grant."revokedAt" IS NULL
	    AND support_grant."expiresAt" > now()
	    AND (support_grant.kind = ? OR support_grant."approvedAt" IS NOT NULL)
	  ORDER BY support_grant.kind = ? DESC, support_grant."expiresAt" DESC
	  LIMIT 1
	) active_grant ON true
	WHERE member."userId" = ?`;

export function impersonationCoverage(
	manager: EntityManager,
	userId: string
): Promise<ImpersonationCoverage[]> {
	return manager.execute<ImpersonationCoverage[]>(IMPERSONATION_COVERAGE_SQL, [
		SupportAccessGrantKind.CUSTOMER,
		SupportAccessGrantKind.CUSTOMER,
		userId,
	]);
}

export function grantedImpersonation(
	coverage: readonly ImpersonationCoverage[]
): ImpersonationGrant[] | null {
	const granted = coverage.flatMap(({ organizationId, ...grant }) =>
		grant.grantId === null ? [] : [{ organizationId, ...grant }]
	);
	return granted.length > 0 && granted.length === coverage.length
		? granted
		: null;
}
