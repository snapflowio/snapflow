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
	databaseImportSizeField,
} from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { destinationFileShape } from '../../backup/dto/backup.dto';
import { flag } from '../../common/dto/fields/boolean.field';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { databaseSelectionShape } from './database-target.dto';

export const databaseLoadShape = {
	databaseName: backupDatabaseNameField.optional().meta({
		description:
			'Database that receives the data; it is created when it does not exist. Leave it out to use the default one',
		example: 'app',
	}),
	replaceExisting: flag(
		'Replace the data the database already holds. Without it, the restore stops when the database is not empty'
	).default(false),
};

export const restoreDatabaseSchema = contract(
	'RestoreDatabase',
	z.strictObject({
		...destinationFileShape,
		...databaseSelectionShape,
		...databaseLoadShape,
	})
);

export type RestoreDatabaseDto = z.output<typeof restoreDatabaseSchema>;

export const createDatabaseImportSchema = contract(
	'CreateDatabaseImport',
	z.strictObject({
		...databaseSelectionShape,
		sizeBytes: databaseImportSizeField,
	})
);

export type CreateDatabaseImportDto = z.output<
	typeof createDatabaseImportSchema
>;

export const databaseImportSchema = contract(
	'DatabaseImport',
	z.object({
		importId: z.uuid(),
		url: z.url().meta({
			description:
				'Upload the dump file here with one PUT request of exactly the given size',
		}),
		contentType: z.string().meta({
			description: 'Content-Type header the upload request must send',
		}),
		expiresAt: z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE }),
	})
);

export type DatabaseImportDto = z.input<typeof databaseImportSchema>;

export const startDatabaseImportSchema = contract(
	'StartDatabaseImport',
	z.strictObject({ ...databaseSelectionShape, ...databaseLoadShape })
);

export type StartDatabaseImportDto = z.output<typeof startDatabaseImportSchema>;
