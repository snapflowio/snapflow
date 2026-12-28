/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	DATABASE_ENGINE_PROFILES,
	type DatabaseEngineProfile,
} from '@snapflow/schemas/database/constants/database-engine.constants';
import { databaseAccountSchema } from '@snapflow/schemas/database/enums/database-account.enum';
import {
	DatabaseEngine,
	databaseEngineSchema,
} from '@snapflow/schemas/database/enums/database-engine.enum';
import {
	SqldNode,
	sqldNodeSchema,
} from '@snapflow/schemas/database/enums/sqld-node.enum';
import {
	databaseIdentifier,
	databasePassword,
} from '@snapflow/schemas/database/fields/database-credential.field';
import { sqldPrimaryUrlField } from '@snapflow/schemas/database/fields/sqld-primary-url.field';
import { SERVICE_PORT_LIMITS } from '@snapflow/schemas/service/constants/service-port.constants';
import { envFileField } from '@snapflow/schemas/service/fields/env-file.field';
import { VOLUME_SIZE_LIMITS } from '@snapflow/schemas/volume/constants/volume.constants';
import * as z from 'zod';
import { expectedTextField } from '../../common/dto/fields/expected-text.field';
import { serviceSchema, toServiceDto } from '../../service/dto/service.dto';
import {
	createServiceShape,
	serviceRuntimeSettingsShape,
	toServiceRuntimeSettings,
	updateServiceShape,
} from '../../service/dto/service-settings.dto';
import type { Service } from '../../service/entities/service.entity';
import { type TagDto, tagSchema } from '../../tag/dto/tag.dto';
import { newVolumeSize } from '../../volume/dto/fields/volume-size.field';
import type { Database } from '../entities/database.entity';
import {
	unsupportedPasswordCharacters,
	unsupportedPasswordMessage,
} from '../utils/database-password-rule.util';
import { tlsServed, tlsSupported } from '../utils/database-tls-state.util';

const image = z
	.string()
	.trim()
	.nonempty()
	.meta({ example: 'postgres:18', description: 'Docker image to run' });

export const databaseSchema = contract(
	'Database',
	serviceSchema.extend({
		engine: databaseEngineSchema,
		image: z.string(),
		databaseName: z.string().nullable(),
		databaseUser: z.string(),
		replicaSets: z.boolean(),
		sqldNode: sqldNodeSchema.nullable(),
		sqldPrimaryUrl: z.string().nullable(),
		enableNamespaces: z.boolean(),
		internalPort: z.int().meta({
			description: 'Port of the database on the environment network',
		}),
		externalPort: z.int().nullable().meta({
			description: 'Public port of the database; null while it is not exposed',
		}),
		dataVersion: z.string().nullable().meta({
			description:
				'Engine version that last ran on the data; null before the first deployment or when the image does not report one',
		}),
		passwordChangePending: z.boolean().meta({
			description:
				'Whether a password change waits for the database to confirm it',
		}),
		env: z.string().nullable().meta({
			description:
				'Additional variables in dotenv format; null without the env_vars read permission',
		}),
		rollbackActive: z.boolean(),
		tlsEnabled: z.boolean().meta({
			description:
				'Whether the server accepts TLS connections with a certificate of the organization database CA; the public connection URL then requires TLS',
		}),
		tlsSupported: z.boolean().meta({
			description: 'Whether the engine of the database can serve TLS',
		}),
		tlsServed: z.boolean().meta({
			description:
				'Whether the database serves TLS with its current settings; false while TLS is off or while a custom command starts a program that does not take the TLS arguments',
		}),
		...serviceRuntimeSettingsShape,
		tags: z.array(tagSchema),
	})
);

export type DatabaseDto = z.input<typeof databaseSchema>;

export interface DatabasePresentation {
	env: string;
	externalPort: number | null;
	dataVersion: string | null;
	tags: TagDto[];
}

export function toDatabaseDto(
	service: Service,
	database: Database,
	{ env, externalPort, dataVersion, tags }: DatabasePresentation
): DatabaseDto {
	return {
		...toServiceDto(service),
		engine: database.engine,
		image: database.image,
		databaseName: database.databaseName,
		databaseUser: database.databaseUser,
		replicaSets: database.replicaSets,
		sqldNode: database.sqldNode,
		sqldPrimaryUrl: database.sqldPrimaryUrl,
		enableNamespaces: database.enableNamespaces,
		internalPort: DATABASE_ENGINE_PROFILES[database.engine].port,
		externalPort,
		dataVersion,
		passwordChangePending: database.encryptedPendingPassword !== null,
		env,
		rollbackActive: database.rollbackActive,
		tlsEnabled: database.tlsEnabled,
		tlsSupported: tlsSupported(database),
		tlsServed: tlsServed({ service, database }),
		...toServiceRuntimeSettings(service),
		tags,
	};
}

const createDatabaseFields = z.strictObject({
	...createServiceShape,
	engine: databaseEngineSchema,
	image: image.optional().meta({
		description: 'Docker image to run; defaults to the image of the engine',
	}),
	databaseName: databaseIdentifier.optional(),
	databaseUser: databaseIdentifier.optional(),
	password: databasePassword.optional().meta({
		description: 'Password of the database user; generated when left out',
	}),
	rootPassword: databasePassword.optional().meta({
		description: 'Root password of MySQL and MariaDB; generated when left out',
	}),
	replicaSets: z.boolean().optional().meta({
		description: 'Run MongoDB as a replica set of one member',
	}),
	sqldNode: sqldNodeSchema.optional(),
	sqldPrimaryUrl: sqldPrimaryUrlField.optional().meta({
		description: 'gRPC URL of the libSQL primary a replica follows',
		example: 'http://primary-x8k2pq:5001',
	}),
	enableNamespaces: z.boolean().optional().meta({
		description: 'Serve several databases from one libSQL server',
	}),
	dataVolumeGiB: newVolumeSize.optional().meta({
		description: `Size of the data volume in GiB; defaults to ${VOLUME_SIZE_LIMITS.DEFAULT_GIB} and can grow later`,
	}),
});

const databaseDefinitionFields = createDatabaseFields.omit({
	environmentId: true,
	appName: true,
});

type DatabaseDefinitionFields = z.output<typeof databaseDefinitionFields>;

type EngineField = keyof DatabaseDefinitionFields;

export function unsupportedDatabaseFields(
	engine: DatabaseEngine
): EngineField[] {
	const { databaseName, fixedUser, rootPassword }: DatabaseEngineProfile =
		DATABASE_ENGINE_PROFILES[engine];
	const libsql = engine === DatabaseEngine.LIBSQL;
	const unsupported: [EngineField, boolean][] = [
		['databaseName', databaseName === null],
		['databaseUser', fixedUser],
		['rootPassword', !rootPassword],
		['replicaSets', engine !== DatabaseEngine.MONGO],
		['sqldNode', !libsql],
		['sqldPrimaryUrl', !libsql],
		['enableNamespaces', !libsql],
	];
	return unsupported.flatMap(([field, applies]) => (applies ? [field] : []));
}

function refineDatabaseDefinition(
	input: DatabaseDefinitionFields,
	context: z.RefinementCtx
): void {
	const profile: DatabaseEngineProfile = DATABASE_ENGINE_PROFILES[input.engine];
	const reject = (field: EngineField, message: string) =>
		context.addIssue({ code: 'custom', path: [field], message });
	for (const field of unsupportedDatabaseFields(input.engine)) {
		if (input[field] !== undefined) {
			reject(field, `Not available for ${input.engine}`);
		}
	}
	const { databaseName = '', databaseUser = '' } = input;
	if (databaseName.length > profile.databaseNameMaxLength) {
		reject(
			'databaseName',
			`Use at most ${profile.databaseNameMaxLength} characters`
		);
	}
	if (databaseUser.length > profile.userMaxLength) {
		reject('databaseUser', `Use at most ${profile.userMaxLength} characters`);
	}
	if (profile.reservedDatabaseNames.includes(databaseName)) {
		reject('databaseName', `${databaseName} is a system database`);
	}
	if (profile.reservedUsers.includes(databaseUser)) {
		reject('databaseUser', `${databaseUser} is a system user`);
	}
	for (const field of ['password', 'rootPassword'] as const) {
		const characters = unsupportedPasswordCharacters(
			input.engine,
			input[field] ?? ''
		);
		if (characters.length > 0) {
			reject(field, unsupportedPasswordMessage(input.engine, characters));
		}
	}
	const replica = input.sqldNode === SqldNode.REPLICA;
	if (replica && !input.sqldPrimaryUrl) {
		reject('sqldPrimaryUrl', 'A replica needs the URL of its primary');
	}
	if (!replica && input.sqldPrimaryUrl) {
		reject('sqldPrimaryUrl', 'Only a replica has a primary URL');
	}
}

export const createDatabaseSchema = contract(
	'CreateDatabase',
	createDatabaseFields.superRefine(refineDatabaseDefinition)
);

export const databaseDefinitionSchema = databaseDefinitionFields.superRefine(
	refineDatabaseDefinition
);

export type DatabaseDefinition = z.output<typeof databaseDefinitionSchema>;

export type CreateDatabaseDto = z.output<typeof createDatabaseSchema>;

export const updateDatabaseSchema = contract(
	'UpdateDatabase',
	z.strictObject({
		...updateServiceShape,
		image: image.optional().meta({
			description:
				'Docker image to run; a deployment refuses a version that cannot read the existing data',
		}),
		rollbackActive: z.boolean().optional(),
		tlsEnabled: z.boolean().optional().meta({
			description:
				'Serve TLS with a certificate of the organization database CA; applies with the next deployment',
		}),
	})
);

export type UpdateDatabaseDto = z.output<typeof updateDatabaseSchema>;

export const saveDatabaseEnvironmentSchema = contract(
	'SaveDatabaseEnvironment',
	z.strictObject({
		env: envFileField.meta({
			description:
				'Additional variables in dotenv format; the variables that hold the credentials cannot be replaced',
		}),
		expectedEnv: expectedTextField,
	})
);

export type SaveDatabaseEnvironmentDto = z.output<
	typeof saveDatabaseEnvironmentSchema
>;

export const saveDatabaseExternalPortSchema = contract(
	'SaveDatabaseExternalPort',
	z.strictObject({
		externalPort: z
			.int()
			.min(SERVICE_PORT_LIMITS.MINIMUM_PORT)
			.max(SERVICE_PORT_LIMITS.MAXIMUM_PORT)
			.nullable()
			.meta({
				description:
					'Preferred public port; another free port is reserved when it is taken. Null closes the public port',
			}),
	})
);

export type SaveDatabaseExternalPortDto = z.output<
	typeof saveDatabaseExternalPortSchema
>;

export const changeDatabasePasswordSchema = contract(
	'ChangeDatabasePassword',
	z.strictObject({
		account: databaseAccountSchema,
		password: databasePassword.optional().meta({
			description: 'New password; generated when left out',
		}),
	})
);

export type ChangeDatabasePasswordDto = z.output<
	typeof changeDatabasePasswordSchema
>;

export const rebuildDatabaseSchema = contract(
	'RebuildDatabase',
	z.strictObject({
		appName: z.string().meta({
			description: 'App name of the database, sent to confirm the loss of data',
		}),
		deleteVolume: z.boolean().meta({
			description:
				'Delete the old data volume; false keeps it as a detached volume',
		}),
	})
);

export type RebuildDatabaseDto = z.output<typeof rebuildDatabaseSchema>;

export const changeDatabaseVolumeSchema = contract(
	'ChangeDatabaseVolume',
	z.strictObject({
		volumeId: z.uuid().meta({
			description:
				'Detached volume with the data of a database of the same engine',
		}),
	})
);

export type ChangeDatabaseVolumeDto = z.output<
	typeof changeDatabaseVolumeSchema
>;

export const databaseConnectionSchema = contract(
	'DatabaseConnection',
	z.object({ host: z.string(), port: z.int(), url: z.string() })
);

export const databaseCredentialsSchema = contract(
	'DatabaseCredentials',
	z.object({
		databaseName: z.string().nullable(),
		databaseUser: z.string(),
		password: z.string(),
		rootPassword: z.string().nullable(),
		internal: databaseConnectionSchema.meta({
			description: 'Connection from services of the same environment',
		}),
		external: databaseConnectionSchema.nullable().meta({
			description:
				'Connection from the internet; null until the public port is open and routed',
		}),
		certificateAuthority: z.string().nullable().meta({
			description:
				'PEM certificate of the organization database CA that signed the server certificate; null while TLS is off',
		}),
	})
);

export type DatabaseConnectionDto = z.input<typeof databaseConnectionSchema>;
export type DatabaseCredentialsDto = z.input<typeof databaseCredentialsSchema>;
