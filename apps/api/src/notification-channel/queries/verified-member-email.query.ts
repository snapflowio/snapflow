/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

const VERIFIED_MEMBER_EMAILS_SQL = `
	SELECT DISTINCT lower(member_user.email) AS email
	FROM member
	JOIN "user" member_user ON member_user.id = member."userId"
	WHERE member."organizationId" = ?
	  AND member_user."emailVerified"
	  AND lower(member_user.email) = ANY(ARRAY[?]::text[])
	ORDER BY email`;

export async function verifiedMemberEmails(
	manager: EntityManager,
	organizationId: string,
	emails: readonly string[]
): Promise<string[]> {
	if (emails.length === 0) return [];
	const rows = await manager.execute<{ email: string }[]>(
		VERIFIED_MEMBER_EMAILS_SQL,
		[organizationId, emails.map((email) => email.toLowerCase())]
	);
	return rows.map(({ email }) => email);
}
