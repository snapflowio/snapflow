/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Redis } from 'ioredis';
import { Command, CommandRunner } from 'nest-commander';
import { Client } from 'pg';
import { databaseEnvironment } from '../../config/environment/namespaces/database.environment';
import { redisEnvironment } from '../../config/environment/namespaces/redis.environment';
import { readEnvironment } from '../../config/environment/utils/read-environment.util';
import { THROTTLER_REDIS_DATABASE } from '../../infra/redis/constants/redis.constants';
import { writeLine } from '../utils/cli-output.util';

const LOCAL_HOSTS: ReadonlySet<string> = new Set([
	'postgres',
	'redis',
	'localhost',
	'127.0.0.1',
	'host.docker.internal',
]);
const DEFAULT_REDIS_DATABASE = 0;
const REDIS_DATABASES = [
	DEFAULT_REDIS_DATABASE,
	THROTTLER_REDIS_DATABASE,
] as const;
const RESET_STATEMENTS = [
	'DROP SCHEMA IF EXISTS public CASCADE',
	'CREATE SCHEMA public AUTHORIZATION CURRENT_USER',
] as const;
const OTHER_SESSIONS_QUERY = `
	SELECT coalesce(nullif(application_name, ''), usename) AS name, count(*)::int AS sessions
	FROM pg_stat_activity
	WHERE datname = current_database()
		AND backend_type = 'client backend'
		AND pid <> pg_backend_pid()
	GROUP BY 1
	ORDER BY 1`;

interface OtherSessions {
	name: string;
	sessions: number;
}

function requireLocalHost(kind: string, url: URL): void {
	if (!LOCAL_HOSTS.has(url.hostname)) {
		throw new Error(`Refusing to reset a ${kind} on ${url.hostname}`);
	}
}

async function requireUnusedDatabase(client: Client): Promise<void> {
	const { rows } = await client.query<OtherSessions>(OTHER_SESSIONS_QUERY);
	if (rows.length === 0) return;
	const users = rows
		.map(({ name, sessions }) => `${name} (${sessions})`)
		.join(', ');
	throw new Error(
		`Refusing to reset a database that is in use; stop the API, the worker and every other client first. Open sessions: ${users}`
	);
}

async function resetDatabase(url: URL): Promise<void> {
	const client = new Client({ connectionString: url.href });
	await client.connect();
	try {
		await requireUnusedDatabase(client);
		for (const statement of RESET_STATEMENTS) await client.query(statement);
	} finally {
		await client.end();
	}
}

async function flushRedis(url: URL): Promise<void> {
	for (const db of REDIS_DATABASES) {
		const redis = new Redis(url.href, { db, lazyConnect: true });
		try {
			await redis.connect();
			await redis.flushdb();
		} finally {
			redis.disconnect();
		}
	}
}

@Command({
	name: 'reset-local-database',
	description:
		'Drop and recreate the development database schema and flush its Redis state',
})
export class ResetLocalDatabaseCommand extends CommandRunner {
	public async run(): Promise<void> {
		const { profile, values } = readEnvironment(process.env, [
			databaseEnvironment,
			redisEnvironment,
		]);
		if (profile.hosted) {
			throw new Error(`Refusing to reset the ${profile.name} database`);
		}
		const databaseUrl = new URL(values.DATABASE_URL);
		const redisUrl = new URL(values.REDIS_URL);
		requireLocalHost('database', databaseUrl);
		requireLocalHost('Redis', redisUrl);
		await resetDatabase(databaseUrl);
		await flushRedis(redisUrl);
		writeLine(
			`Reset database ${databaseUrl.pathname.slice(1)} on ${databaseUrl.hostname} and flushed Redis on ${redisUrl.hostname}`
		);
	}
}
