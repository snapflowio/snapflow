/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TSMigrationGenerator } from '@mikro-orm/migrations';
import { DATABASE_EXTENSION_OPERATOR_CLASSES } from '../constants/database-extension.constants';

type SchemaDiff = Parameters<TSMigrationGenerator['generateMigrationFile']>[1];

function usedExtensions(statements: readonly string[]): string[] {
	return Object.entries(DATABASE_EXTENSION_OPERATOR_CLASSES)
		.filter(([, operatorClasses]) =>
			statements.some((statement) =>
				operatorClasses.some((operatorClass) =>
					statement.includes(operatorClass)
				)
			)
		)
		.map(([extension]) => extension);
}

export class ExtensionMigrationGenerator extends TSMigrationGenerator {
	override generateMigrationFile(className: string, diff: SchemaDiff): string {
		const extensions = usedExtensions(diff.up);
		return super.generateMigrationFile(className, {
			up: [
				...extensions.map(
					(extension) => `create extension if not exists "${extension}";`
				),
				...diff.up,
			],
			down:
				diff.down.length > 0
					? [
							...diff.down,
							...extensions.map(
								(extension) => `drop extension if exists "${extension}";`
							),
						]
					: diff.down,
		});
	}
}
