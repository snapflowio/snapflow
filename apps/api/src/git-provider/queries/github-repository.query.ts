/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';

export interface GithubRepository {
	id: string;
	owner: string;
	name: string;
}

const REPOSITORY_TABLES = ['application', 'compose'] as const;

const ADOPT_REPOSITORY_SQL = REPOSITORY_TABLES.map(
	(table) => `UPDATE ${table}
		SET "githubRepositoryId" = ?, owner = ?, repository = ?
		WHERE "githubProviderId" = ?
		  AND (
		    ("githubRepositoryId" = ? AND (owner <> ? OR repository <> ?))
		    OR (
		      "githubRepositoryId" IS NULL
		      AND lower(owner) = lower(?)
		      AND lower(repository) = lower(?)
		    )
		  )`
);

export async function adoptGithubRepository(
	manager: EntityManager,
	providerId: string,
	{ id, owner, name }: GithubRepository
): Promise<void> {
	const parameters = [
		id,
		owner,
		name,
		providerId,
		id,
		owner,
		name,
		owner,
		name,
	];
	await manager.transactional(async (transaction) => {
		for (const statement of ADOPT_REPOSITORY_SQL) {
			await transaction.execute(statement, parameters);
		}
	});
}

const NAMED_REPOSITORY_FILTER = `"githubProviderId" = ?
	  AND lower(owner) = lower(?)
	  AND lower(repository) = lower(?)`;

const OTHER_REPOSITORY_IDS_SQL = REPOSITORY_TABLES.map(
	(table) => `SELECT "githubRepositoryId" AS id
	FROM ${table}
	WHERE ${NAMED_REPOSITORY_FILTER}
	  AND "githubRepositoryId" <> ?`
).join(' UNION ');

const REPLACE_REPOSITORY_SQL = REPOSITORY_TABLES.map(
	(table) => `UPDATE ${table}
		SET "githubRepositoryId" = ?
		WHERE ${NAMED_REPOSITORY_FILTER}
		  AND "githubRepositoryId" = ?`
);

export async function otherGithubRepositoryIds(
	manager: EntityManager,
	providerId: string,
	{ id, owner, name }: GithubRepository
): Promise<string[]> {
	const filter = [providerId, owner, name, id];
	const rows = await manager.execute<{ id: string }[]>(
		OTHER_REPOSITORY_IDS_SQL,
		[...filter, ...filter]
	);
	return rows.map((row) => row.id);
}

export async function replaceGithubRepository(
	manager: EntityManager,
	providerId: string,
	replacedId: string,
	{ id, owner, name }: GithubRepository
): Promise<void> {
	await manager.transactional(async (transaction) => {
		for (const statement of REPLACE_REPOSITORY_SQL) {
			await transaction.execute(statement, [
				id,
				providerId,
				owner,
				name,
				replacedId,
			]);
		}
	});
}
