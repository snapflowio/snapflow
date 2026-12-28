/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { ORGANIZATION_ROLE_SEPARATOR } from '@snapflow/organization-access';
import { UserAccessStatus } from '../../user/enums/user-access-status.enum';
import {
	LEGAL_CHANGE_NOTICE_ADMIN_ROLES,
	LegalChangeNoticeAudience,
} from '../constants/legal-change-notice.constants';
import { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';

interface AudienceFilter {
	readonly sql: string;
	readonly bindings: readonly unknown[];
}

const LIVE_MEMBERSHIP = `FROM member
	JOIN organization ON organization.id = member."organizationId"
	WHERE member."userId" = account.id
	  AND organization."deletedAt" IS NULL`;

const AUDIENCE_FILTER: Readonly<
	Record<LegalChangeNoticeAudience, AudienceFilter>
> = {
	[LegalChangeNoticeAudience.USERS]: { sql: 'TRUE', bindings: [] },
	[LegalChangeNoticeAudience.HOST_MEMBERS]: {
		sql: `EXISTS (SELECT 1 ${LIVE_MEMBERSHIP}
			  AND EXISTS (SELECT 1 FROM legal_acceptance acceptance
				WHERE acceptance."organizationId" = organization.id
				  AND acceptance.kind = ?))`,
		bindings: [LegalAcceptanceKind.HOST_TERMS],
	},
	[LegalChangeNoticeAudience.ORGANIZATION_ADMINS]: {
		sql: `EXISTS (SELECT 1 ${LIVE_MEMBERSHIP}
			  AND string_to_array(member.role, ?) && ARRAY[?]::text[])`,
		bindings: [
			ORGANIZATION_ROLE_SEPARATOR,
			[...LEGAL_CHANGE_NOTICE_ADMIN_ROLES],
		],
	},
};

export async function legalChangeNoticeRecipients(
	manager: EntityManager,
	{
		audience,
		noticeKeyPrefix,
		limit,
	}: {
		audience: LegalChangeNoticeAudience;
		noticeKeyPrefix: string;
		limit: number;
	}
): Promise<string[]> {
	const filter = AUDIENCE_FILTER[audience];
	const rows = await manager.execute<{ id: string }[]>(
		`SELECT account.id
		 FROM "user" account
		 WHERE account."accessStatus" = ?
		   AND ${filter.sql}
		   AND NOT EXISTS (
			SELECT 1 FROM realtime_outbox_deduplication claim
			WHERE claim."deduplicationKey" = ? || account.id::text
		   )
		 ORDER BY account.id
		 LIMIT ?`,
		[UserAccessStatus.APPROVED, ...filter.bindings, noticeKeyPrefix, limit]
	);
	return rows.map(({ id }) => id);
}
