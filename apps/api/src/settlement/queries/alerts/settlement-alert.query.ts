/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { parseDatabaseTimestamp } from '../../../infra/database/utils/database-time.util';
import type { SettlementAlertKind } from '../../constants/settlement-alert.constants';

const OPEN = '"acknowledgedAt" IS NULL AND "clearedAt" IS NULL';

const RAISE_SQL = `
	INSERT INTO settlement_alert (kind, subject, message, "raisedAt", "lastRaisedAt")
	VALUES (?, ?, ?, clock_timestamp(), clock_timestamp())
	ON CONFLICT (kind, subject) WHERE ${OPEN}
	DO UPDATE SET
		message = excluded.message,
		"lastRaisedAt" = excluded."lastRaisedAt",
		occurrences = settlement_alert.occurrences + 1
	RETURNING (xmax = 0) AS opened`;

const CLEAR_SQL = `
	UPDATE settlement_alert SET "clearedAt" = clock_timestamp()
	WHERE kind = ? AND subject = ? AND ${OPEN}`;

const CLEAR_KIND_SQL = `
	UPDATE settlement_alert SET "clearedAt" = clock_timestamp()
	WHERE kind = ? AND ${OPEN}`;

const CLEAR_EXCEPT_SQL = `${CLEAR_KIND_SQL} AND subject <> ALL(ARRAY[?]::varchar[])`;

const PUBLISHABLE_SQL = `
	SELECT id, kind, message, "raisedAt",
		coalesce("acknowledgedAt", "clearedAt") AS "closedAt",
		clock_timestamp() AS now
	FROM settlement_alert
	WHERE (${OPEN})
	   OR coalesce("acknowledgedAt", "clearedAt") > clock_timestamp() - make_interval(secs => ?)
	ORDER BY coalesce("acknowledgedAt", "clearedAt") IS NOT NULL, "raisedAt", id
	LIMIT ?`;

export interface PublishableSettlementAlert {
	id: string;
	kind: SettlementAlertKind;
	message: string;
	raisedAt: Date;
	closedAt: Date | null;
	now: Date;
}

export async function raiseSettlementAlert(
	manager: EntityManager,
	kind: SettlementAlertKind,
	subject: string,
	message: string
): Promise<boolean> {
	const [row] = await manager.execute<{ opened: boolean }[]>(RAISE_SQL, [
		kind,
		subject,
		message,
	]);
	return row?.opened === true;
}

export async function clearSettlementAlert(
	manager: EntityManager,
	kind: SettlementAlertKind,
	subject: string
): Promise<void> {
	await manager.execute(CLEAR_SQL, [kind, subject]);
}

export async function clearSettlementAlertsExcept(
	manager: EntityManager,
	kind: SettlementAlertKind,
	standingSubjects: readonly string[]
): Promise<void> {
	if (standingSubjects.length === 0) {
		await manager.execute(CLEAR_KIND_SQL, [kind]);
		return;
	}
	await manager.execute(CLEAR_EXCEPT_SQL, [kind, [...standingSubjects]]);
}

export async function publishableSettlementAlerts(
	manager: EntityManager,
	recentlyClosedSeconds: number,
	limit: number
): Promise<PublishableSettlementAlert[]> {
	const rows = await manager.execute<
		(Omit<PublishableSettlementAlert, 'raisedAt' | 'closedAt' | 'now'> & {
			raisedAt: unknown;
			closedAt: unknown;
			now: unknown;
		})[]
	>(PUBLISHABLE_SQL, [recentlyClosedSeconds, limit]);
	return rows.map((row) => ({
		...row,
		raisedAt: parseDatabaseTimestamp(row.raisedAt),
		closedAt:
			row.closedAt === null ? null : parseDatabaseTimestamp(row.closedAt),
		now: parseDatabaseTimestamp(row.now),
	}));
}
