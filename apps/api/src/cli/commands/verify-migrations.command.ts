/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { MikroORM } from '@mikro-orm/postgresql';
import { Command, CommandRunner } from 'nest-commander';
import { MIGRATIONS } from '../../migrations/migration-list';
import { writeLine } from '../utils/cli-output.util';

const INITIAL_MIGRATION_COUNT = 1;

@Command({
	name: 'verify-migrations',
	description:
		'Check that the single initial migration builds a database that matches the entities',
})
export class VerifyMigrationsCommand extends CommandRunner {
	public async run(): Promise<void> {
		const problems = [...this.migrationCount(), ...(await this.schemaDrift())];
		if (problems.length > 0) {
			throw new Error(problems.join('\n'));
		}
		writeLine('The initial migration matches the entities');
	}

	private migrationCount(): string[] {
		return MIGRATIONS.length === INITIAL_MIGRATION_COUNT
			? []
			: [
					`Expected one regenerated initial migration, found ${MIGRATIONS.length}: ${MIGRATIONS.map((migration) => migration.name).join(', ')}`,
				];
	}

	private async schemaDrift(): Promise<string[]> {
		const { default: config } = await import('../../migrations/data-source');
		const orm = await MikroORM.init(config);
		try {
			return [
				...(await this.databaseDrift(orm)),
				...(await this.snapshotDrift(orm)),
			];
		} finally {
			await orm.close(true);
		}
	}

	private async databaseDrift(orm: MikroORM): Promise<string[]> {
		const drift = (await orm.schema.getUpdateSchemaSQL()).trim();
		return drift
			? [`The migrated database differs from the entities:\n${drift}`]
			: [];
	}

	private async snapshotDrift(orm: MikroORM): Promise<string[]> {
		const { pathTs, snapshotName } = orm.config.get('migrations');
		if (!pathTs || !snapshotName) {
			return ['The migration configuration names no schema snapshot'];
		}
		const snapshotPath = join(pathTs, `${snapshotName}.json`);
		const stored: unknown = JSON.parse(await readFile(snapshotPath, 'utf8'));
		const target: unknown = JSON.parse(
			JSON.stringify(orm.schema.getTargetSchema())
		);
		return isDeepStrictEqual(stored, target)
			? []
			: [
					`The schema snapshot ${snapshotPath} differs from the entities; regenerate the initial migration`,
				];
	}
}
