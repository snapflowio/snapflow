/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	backupDatabasePasswordField,
	backupDatabaseUserField,
} from '@snapflow/schemas/backup/schemas/backup-fields.schema';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { databaseEngineSchema } from '@snapflow/schemas/database/enums/database-engine.enum';
import { logContainerName } from '@snapflow/schemas/log/schemas/log-query.schema';
import * as z from 'zod';

export const composeServiceNameField = logContainerName.meta({
	description:
		'Compose service whose container runs the database; required for Compose projects and not allowed for databases',
	example: 'db',
});

export const composeDatabaseEngineField = databaseEngineSchema.meta({
	description:
		'Engine of the database in the Compose service. Leave it out to detect it from the image; not allowed for databases',
});

export const databaseSelectionShape = {
	serviceName: composeServiceNameField.optional(),
	engine: composeDatabaseEngineField.optional(),
	databaseUser: backupDatabaseUserField.optional(),
	databasePassword: backupDatabasePasswordField.optional(),
};

export const composeDatabaseSchema = contract(
	'ComposeDatabase',
	z.object({
		serviceName: z.string().meta({ example: 'db' }),
		engine: databaseEngineSchema,
		databaseName: z.string().nullable().meta({
			description:
				'Default database of the container; null when the container sets none',
			example: 'app',
		}),
	})
);

export type ComposeDatabaseDto = z.input<typeof composeDatabaseSchema>;
