/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { DatabaseEngine, type ServiceBackup } from '@snapflow/api-client';
import {
	backupDatabasePasswordField,
	backupDatabaseUserField,
} from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import * as z from 'zod';
import type { ChipOption } from '#lib/components/ui/chip/chip-selection.ts';
import { DATABASE_ENGINE_LABEL } from '#lib/features/services/lib/database-engine.ts';

const DUMPABLE_ENGINES: readonly DatabaseEngine[] = [
	DatabaseEngine.Postgres,
	DatabaseEngine.Mysql,
	DatabaseEngine.Mariadb,
	DatabaseEngine.Mongo,
];

export const DUMPABLE_ENGINE_OPTIONS: readonly ChipOption[] =
	DUMPABLE_ENGINES.map((value) => ({
		value,
		label: DATABASE_ENGINE_LABEL[value],
	}));

export function canDumpEngine(engine: DatabaseEngine): boolean {
	return DUMPABLE_ENGINES.includes(engine);
}

const connectionFields = z.object({
	serviceName: z.string(),
	engine: z.enum(DatabaseEngine).or(z.literal('')),
	customSignIn: z.boolean(),
	databaseUser: z.string(),
	databasePassword: z.string(),
	passwordSaved: z.boolean(),
});

export type DatabaseConnection = z.input<typeof connectionFields>;

function connectionProblem(connection: DatabaseConnection): string | undefined {
	if (!connection.serviceName) return 'Choose a Compose service';
	if (!connection.engine) return 'Choose the database type';
	if (!connection.customSignIn) return undefined;
	if (!connection.databasePassword && !connection.passwordSaved) {
		return 'Enter the password of the user';
	}
	const checks = [
		connection.databaseUser &&
			backupDatabaseUserField.safeParse(connection.databaseUser),
		connection.databasePassword &&
			backupDatabasePasswordField.safeParse(connection.databasePassword),
	];
	return checks
		.flatMap((check) => (check ? (check.error?.issues ?? []) : []))
		.at(0)?.message;
}

export const databaseConnectionField = connectionFields
	.superRefine((connection, context) => {
		const message = connectionProblem(connection);
		if (message) context.addIssue({ code: 'custom', message });
	})
	.nullable();

export function databaseConnection(
	backup: ServiceBackup | null
): DatabaseConnection {
	return {
		serviceName: backup?.serviceName ?? '',
		engine: backup?.engine ?? '',
		customSignIn: backup?.hasDatabasePassword ?? false,
		databaseUser: backup?.databaseUser ?? '',
		databasePassword: '',
		passwordSaved: backup?.hasDatabasePassword ?? false,
	};
}

export function databaseConnectionBody(connection: DatabaseConnection | null) {
	if (!connection) return {};
	const { serviceName, engine, customSignIn, databaseUser, databasePassword } =
		connection;
	return {
		serviceName,
		engine: engine || undefined,
		...(customSignIn && {
			databaseUser: databaseUser || undefined,
			databasePassword,
		}),
	};
}

export function databaseConnectionChange(
	connection: DatabaseConnection | null,
	backup: ServiceBackup
) {
	if (!connection) return {};
	const { serviceName, engine, customSignIn, databaseUser, databasePassword } =
		connection;
	const moved = serviceName !== backup.serviceName || engine !== backup.engine;
	const target = moved ? { serviceName, engine: engine || undefined } : {};
	if (!customSignIn) {
		return backup.hasDatabasePassword
			? { ...target, databaseUser: null, databasePassword: null }
			: target;
	}
	return {
		...target,
		...(databaseUser !== (backup.databaseUser ?? '') && {
			databaseUser: databaseUser || null,
		}),
		...(databasePassword && { databasePassword }),
	};
}
