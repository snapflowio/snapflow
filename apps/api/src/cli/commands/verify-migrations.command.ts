/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { spawn } from 'node:child_process';
import type { Migration } from '@mikro-orm/migrations';
import { MikroORM } from '@mikro-orm/postgresql';
import { Command, CommandRunner } from 'nest-commander';
import { MIGRATIONS } from '../../migrations/migration-list';
import { writeLine } from '../cli-output.util';

const BASELINE_MIGRATION = 'Migration20261128173220';
const LINTER = 'squawk';
const POSTGRES_VERSION = '17.12';
const STYLE_RULES = [
	'ban-char-field',
	'prefer-bigint-over-int',
	'prefer-bigint-over-smallint',
	'prefer-text-field',
	'prefer-timestamp-tz',
];
const CONNECTION_LEVEL_RULES = [
	'require-lock-timeout',
	'require-statement-timeout',
];

interface LintViolation {
	line: number;
	column: number;
	rule_name: string;
	message: string;
	help: string | null;
}

const queriesOnly = new Proxy(
	{},
	{
		get() {
			throw new Error(
				'Migrations must queue their SQL with this.addSql() so they can be linted'
			);
		},
	}
) as ConstructorParameters<typeof Migration>[0];

@Command({
	name: 'verify-migrations',
	description:
		'Check that the migrated database matches the entities and lint every migration after the baseline',
})
export class VerifyMigrationsCommand extends CommandRunner {
	public async run(): Promise<void> {
		const problems = [
			...(await this.schemaDrift()),
			...(await this.lintMigrations()),
		];
		if (problems.length > 0) {
			throw new Error(problems.join('\n'));
		}
		writeLine('Migrations match the entities and pass the linter');
	}

	private async schemaDrift(): Promise<string[]> {
		const { default: config } = await import('../../migrations/data-source');
		const orm = await MikroORM.init(config);
		try {
			const drift = (await orm.schema.getUpdateSchemaSQL()).trim();
			return drift
				? [`The migrated database differs from the entities:\n${drift}`]
				: [];
		} finally {
			await orm.close(true);
		}
	}

	private async lintMigrations(): Promise<string[]> {
		const problems: string[] = [];
		for (const MigrationClass of MIGRATIONS) {
			const migration = new MigrationClass(queriesOnly, queriesOnly);
			const name = migration.name ?? MigrationClass.name;
			if (name.localeCompare(BASELINE_MIGRATION) <= 0) continue;
			await migration.up();
			const sql = migration
				.getQueries()
				.map((query) => String(query).trim().replace(/;?$/, ';'))
				.join('\n\n');
			const violations = await lint(
				`${name}.sql`,
				sql,
				migration.isTransactional()
			);
			problems.push(
				...violations.map(
					(violation) =>
						`${name}:${violation.line + 1}:${violation.column + 1} ${violation.rule_name}: ${violation.message}${violation.help ? ` (${violation.help})` : ''}`
				)
			);
		}
		return problems;
	}
}

function lint(
	filePath: string,
	sql: string,
	transactional: boolean
): Promise<LintViolation[]> {
	return new Promise((resolve, reject) => {
		const linter = spawn(
			LINTER,
			[
				'--reporter',
				'json',
				'--pg-version',
				POSTGRES_VERSION,
				'--exclude',
				[...STYLE_RULES, ...CONNECTION_LEVEL_RULES].join(','),
				'--stdin-filepath',
				filePath,
				transactional
					? '--assume-in-transaction'
					: '--no-assume-in-transaction',
			],
			{ stdio: ['pipe', 'pipe', 'inherit'] }
		);
		let output = '';
		linter.stdout.setEncoding('utf8');
		linter.stdout.on('data', (chunk: string) => {
			output += chunk;
		});
		linter.on('error', reject);
		linter.on('close', (code, signal) => {
			if (signal !== null || (code !== 0 && output.trim() === '')) {
				reject(
					new Error(
						`${LINTER} failed on ${filePath} with ${signal ?? `exit code ${code}`}`
					)
				);
				return;
			}
			try {
				resolve(JSON.parse(output || '[]') as LintViolation[]);
			} catch (error) {
				reject(error);
			}
		});
		linter.stdin.end(sql);
	});
}
