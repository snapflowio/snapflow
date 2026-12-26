/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { parseDatabaseTimestamp } from '../../infra/database/utils/database-time.util';

export interface OrganizationMemberRow {
	id: string;
	userId: string;
	name: string;
	email: string;
	image: string | null;
	role: string;
	createdAt: Date;
}

type StoredMemberRow = Omit<OrganizationMemberRow, 'createdAt'> & {
	createdAt: unknown;
};

function toMemberRow(row: StoredMemberRow): OrganizationMemberRow {
	return { ...row, createdAt: parseDatabaseTimestamp(row.createdAt) };
}

const MEMBER_COLUMNS = `m.id, m."userId", u.name, u.email, u.image, m.role, m."createdAt"`;

export async function organizationMembers(
	manager: EntityManager,
	organizationId: string,
	limit: number
): Promise<OrganizationMemberRow[]> {
	const rows = await manager.execute<StoredMemberRow[]>(
		`SELECT ${MEMBER_COLUMNS}
		FROM member m
		JOIN "user" u ON u.id = m."userId"
		WHERE m."organizationId" = ?
		ORDER BY m."createdAt", m.id
		LIMIT ?`,
		[organizationId, limit]
	);
	return rows.map(toMemberRow);
}

export async function organizationMember(
	manager: EntityManager,
	organizationId: string,
	memberId: string
): Promise<OrganizationMemberRow | null> {
	const [row] = await manager.execute<StoredMemberRow[]>(
		`SELECT ${MEMBER_COLUMNS}
		FROM member m
		JOIN "user" u ON u.id = m."userId"
		WHERE m."organizationId" = ? AND m.id = ?`,
		[organizationId, memberId]
	);
	return row ? toMemberRow(row) : null;
}
