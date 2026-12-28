/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { type ObjectQuery, raw } from '@mikro-orm/core';
import type { AuditLog } from '../../audit/entities/audit-log.entity';
import { SUPPORT_ACCESS_TRACE_MARGIN_SECONDS } from '../constants/support-access.constants';
import { SupportAccessGrantKind } from '../enums/support-access-grant-kind.enum';

const customerVisibleAuditSql = (audit: string) => `(
	${audit}."impersonatedBy" IS NULL
	OR NOT EXISTS (
		SELECT 1
		FROM support_access_grant concealed
		WHERE concealed.kind = ?
		  AND (concealed."noticeWithheld" OR concealed."notifyAfter" > now())
		  AND (
		    concealed."organizationId" = ${audit}."organizationId"
		    OR (
		      ${audit}."organizationId" IS NULL
		      AND EXISTS (
		        SELECT 1
		        FROM member
		        WHERE member."organizationId" = concealed."organizationId"
		          AND member."userId" = ${audit}."userId"
		      )
		    )
		  )
		  AND ${audit}."createdAt" >= concealed."approvedAt"
		  AND ${audit}."createdAt" <= COALESCE(concealed."revokedAt", concealed."expiresAt")
		      + make_interval(secs => ?)
		  AND NOT EXISTS (
		    SELECT 1
		    FROM support_access_grant granted
		    WHERE granted.kind = ?
		      AND granted."organizationId" = concealed."organizationId"
		      AND ${audit}."createdAt" >= granted."createdAt"
		      AND ${audit}."createdAt" <= COALESCE(granted."revokedAt", granted."expiresAt")
		  )
	)
)`;

export function customerVisibleAudit(): ObjectQuery<AuditLog> {
	return {
		[raw(customerVisibleAuditSql, [
			SupportAccessGrantKind.EMERGENCY,
			SUPPORT_ACCESS_TRACE_MARGIN_SECONDS,
			SupportAccessGrantKind.CUSTOMER,
		])]: true,
	};
}
