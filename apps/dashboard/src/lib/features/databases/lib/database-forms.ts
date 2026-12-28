/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateDatabase,
	DatabaseEngine,
	SqldNode,
} from '@snapflow/api-client';
import {
	DATABASE_ENGINE_PROFILES,
	DATABASE_PASSWORD_ALPHABET,
	DATABASE_PASSWORD_LIMITS,
	type DatabaseEngineProfile,
} from '@snapflow/schemas/database/constants/database-engine.constants';
import {
	databaseIdentifier,
	databasePassword,
} from '@snapflow/schemas/database/fields/database-credential.field';
import { sqldPrimaryUrlField } from '@snapflow/schemas/database/fields/sqld-primary-url.field';
import * as z from 'zod';
import { DATABASE_ENGINE_LABEL } from '#lib/features/services/lib/database-engine.ts';
import { portText } from '#lib/features/services/lib/forms/port-field.ts';
import { optionalVolumeSizeText } from '#lib/features/volumes/lib/volume-size.ts';
import { toOptionalNumber } from '#lib/utils/format.ts';
import { randomText } from '#lib/utils/random.ts';

export interface NewDatabaseFormValues {
	name: string;
	appName: string;
	description: string;
	image: string;
	databaseName: string;
	databaseUser: string;
	password: string;
	rootPassword: string;
	replicaSets: boolean;
	sqldNode: SqldNode;
	sqldPrimaryUrl: string;
	enableNamespaces: boolean;
	dataVolumeGiB: string;
}

export function engineProfile(engine: DatabaseEngine): DatabaseEngineProfile {
	return DATABASE_ENGINE_PROFILES[engine];
}

export function generateDatabasePassword(): string {
	return randomText(
		DATABASE_PASSWORD_ALPHABET,
		DATABASE_PASSWORD_LIMITS.GENERATED_LENGTH
	);
}

export function passwordHint(engine: DatabaseEngine): string | undefined {
	const excluded = engineProfile(engine).passwordExcludedCharacters;
	return excluded
		? `${DATABASE_ENGINE_LABEL[engine]} does not accept ${[...excluded].join(' ')} here.`
		: undefined;
}

function passwordField(engine: DatabaseEngine) {
	const excluded = [...engineProfile(engine).passwordExcludedCharacters];
	return databasePassword.refine(
		(password) => !excluded.some((character) => password.includes(character)),
		passwordHint(engine)
	);
}

function identifierField(
	maximumLength: number,
	reserved: readonly string[],
	noun: string
) {
	return z
		.string()
		.trim()
		.pipe(databaseIdentifier)
		.refine(
			(value) => value.length <= maximumLength,
			`Use at most ${maximumLength} characters`
		)
		.refine((value) => !reserved.includes(value), {
			error: ({ input }) => `${input} is a system ${noun}`,
		});
}

const imageField = z.string().trim().min(1, 'Docker image is required');

export function newDatabaseFormSchema(engine: DatabaseEngine) {
	const profile = engineProfile(engine);
	const password = passwordField(engine);
	return z
		.object({
			name: z.string().trim().min(1, 'Name is required'),
			appName: z.string(),
			description: z.string(),
			image: imageField,
			databaseName:
				profile.databaseName === null
					? z.string()
					: identifierField(
							profile.databaseNameMaxLength,
							profile.reservedDatabaseNames,
							'database'
						),
			databaseUser: profile.fixedUser
				? z.string()
				: identifierField(profile.userMaxLength, profile.reservedUsers, 'user'),
			password,
			rootPassword: profile.rootPassword ? password : z.string(),
			replicaSets: z.boolean(),
			sqldNode: z.enum(SqldNode),
			sqldPrimaryUrl: z.string().trim(),
			enableNamespaces: z.boolean(),
			dataVolumeGiB: optionalVolumeSizeText,
		})
		.superRefine(({ sqldNode, sqldPrimaryUrl }, context) => {
			if (sqldNode !== SqldNode.Replica) return;
			const result = sqldPrimaryUrlField.safeParse(sqldPrimaryUrl);
			if (result.success) return;
			for (const { message } of result.error.issues) {
				context.addIssue({ code: 'custom', path: ['sqldPrimaryUrl'], message });
			}
		});
}

export function newDatabaseFormValues(
	engine: DatabaseEngine
): NewDatabaseFormValues {
	const profile = engineProfile(engine);
	return {
		name: DATABASE_ENGINE_LABEL[engine],
		appName: '',
		description: '',
		image: profile.image,
		databaseName: profile.databaseName ?? '',
		databaseUser: profile.user,
		password: generateDatabasePassword(),
		rootPassword: profile.rootPassword ? generateDatabasePassword() : '',
		replicaSets: false,
		sqldNode: SqldNode.Primary,
		sqldPrimaryUrl: '',
		enableNamespaces: false,
		dataVolumeGiB: '',
	};
}

export function createDatabaseBody(
	engine: DatabaseEngine,
	environmentId: string,
	values: NewDatabaseFormValues
): CreateDatabase {
	const profile = engineProfile(engine);
	return {
		environmentId,
		engine,
		name: values.name.trim(),
		appName: values.appName.trim() || undefined,
		description: values.description.trim() || null,
		image: values.image.trim(),
		databaseName:
			profile.databaseName === null ? undefined : values.databaseName.trim(),
		databaseUser: profile.fixedUser ? undefined : values.databaseUser.trim(),
		password: values.password,
		rootPassword: profile.rootPassword ? values.rootPassword : undefined,
		dataVolumeGiB: toOptionalNumber(values.dataVolumeGiB),
		...(engine === DatabaseEngine.Mongo && {
			replicaSets: values.replicaSets,
		}),
		...(engine === DatabaseEngine.Libsql && {
			sqldNode: values.sqldNode,
			sqldPrimaryUrl:
				values.sqldNode === SqldNode.Replica
					? values.sqldPrimaryUrl.trim()
					: undefined,
			enableNamespaces: values.enableNamespaces,
		}),
	};
}

export const databaseImageFormSchema = z.object({ image: imageField });

export function changePasswordFormSchema(engine: DatabaseEngine) {
	return z.object({ password: passwordField(engine) });
}

export const externalPortFormSchema = z.object({ externalPort: portText() });
