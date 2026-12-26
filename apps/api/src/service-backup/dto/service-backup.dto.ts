/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	backupCustomNameField,
	backupDatabaseNameField,
	backupDatabasePasswordField,
	backupDatabaseUserField,
	backupFileKeyField,
} from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { databaseEngineSchema } from '@snapflow/schemas/database/enums/database-engine.enum';
import * as z from 'zod';
import {
	backupListShape,
	createRecurringBackupShape,
	recurringBackupShape,
	toBackupListFields,
	toRecurringBackupDto,
	updateRecurringBackupShape,
} from '../../backup/dto/backup.dto';
import type { BackupListEntry } from '../../backup/types/recurring-backup.types';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { flag } from '../../common/dto/fields/boolean.field';
import type { ServiceBackup } from '../entities/service-backup.entity';
import { databaseLoadShape } from './database-restore.dto';
import {
	composeDatabaseEngineField,
	composeServiceNameField,
	databaseSelectionShape,
} from './database-target.dto';

export const serviceBackupSchema = contract(
	'ServiceBackup',
	z.object({
		...recurringBackupShape,
		databaseName: z.string().meta({ example: 'app' }),
		customName: z.string(),
		serviceName: z.string().nullable().meta({
			description:
				'Compose service whose container runs the database; null for databases',
			example: 'db',
		}),
		engine: databaseEngineSchema.nullable().meta({
			description:
				'Engine of the database in the Compose service; null for databases',
		}),
		databaseUser: z.string().nullable().meta({
			description:
				'User that signs in; null uses the one from the variables of the container',
		}),
		hasDatabasePassword: flag(
			'A password is saved for this backup; without one, the variables of the container are used'
		),
	})
);

export type ServiceBackupDto = z.input<typeof serviceBackupSchema>;

export function toServiceBackupDto(backup: ServiceBackup): ServiceBackupDto {
	return {
		...toRecurringBackupDto(backup),
		databaseName: backup.databaseName,
		customName: backup.customName,
		serviceName: backup.serviceName,
		engine: backup.engine,
		databaseUser: backup.databaseUser,
		hasDatabasePassword: backup.encryptedDatabasePassword !== null,
	};
}

export const serviceBackupListItemSchema = contract(
	'ServiceBackupListItem',
	serviceBackupSchema.extend(backupListShape)
);

export const serviceBackupPageSchema = cursorPage(
	'ServiceBackupPage',
	serviceBackupListItemSchema
);

export type ServiceBackupPageDto = z.input<typeof serviceBackupPageSchema>;

export function toServiceBackupListItemDto({
	backup,
	details,
}: BackupListEntry<ServiceBackup>): z.input<
	typeof serviceBackupListItemSchema
> {
	return { ...toServiceBackupDto(backup), ...toBackupListFields(details) };
}

export const createServiceBackupSchema = contract(
	'CreateServiceBackup',
	z.strictObject({
		...createRecurringBackupShape,
		...databaseSelectionShape,
		databaseName: backupDatabaseNameField.optional().meta({
			description:
				'Database to dump; leave it out to use the default one. MongoDB has no default',
			example: 'app',
		}),
		customName: backupCustomNameField.default(''),
	})
);

export type CreateServiceBackupDto = z.output<typeof createServiceBackupSchema>;

export const updateServiceBackupSchema = contract(
	'UpdateServiceBackup',
	z
		.strictObject({
			...updateRecurringBackupShape,
			databaseName: backupDatabaseNameField,
			customName: backupCustomNameField,
			serviceName: composeServiceNameField,
			engine: composeDatabaseEngineField,
			databaseUser: backupDatabaseUserField.nullable(),
			databasePassword: backupDatabasePasswordField.nullable(),
		})
		.partial()
);

export type UpdateServiceBackupDto = z.output<typeof updateServiceBackupSchema>;

export const restoreServiceBackupSchema = contract(
	'RestoreServiceBackup',
	z.strictObject({ file: backupFileKeyField, ...databaseLoadShape })
);

export type RestoreServiceBackupDto = z.output<
	typeof restoreServiceBackupSchema
>;
