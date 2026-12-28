/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	backupDatabaseNameField,
	backupFileKeyField,
	backupVolumeNameField,
} from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import * as z from 'zod';
import { BackupKind } from '#lib/api/backups.ts';
import { databaseConnectionField } from './database-connection.ts';

const DESTINATION_REQUIRED_MESSAGE = 'Choose a destination';

const TARGET_FIELD = {
	[BackupKind.Database]: backupDatabaseNameField,
	[BackupKind.Volume]: backupVolumeNameField,
} as const;

export function restoreFormSchema(kind: BackupKind) {
	return z.object({
		destinationId: z.string().min(1, DESTINATION_REQUIRED_MESSAGE),
		file: backupFileKeyField,
		target: TARGET_FIELD[kind],
		connection: databaseConnectionField,
		replaceExisting: z.boolean(),
	});
}

export type RestoreFormValues = z.input<ReturnType<typeof restoreFormSchema>>;
