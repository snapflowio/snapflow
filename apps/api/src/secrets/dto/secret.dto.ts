/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { cursorPage } from '../../common/dto/cursor-page.dto';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import {
	SECRET_ENVIRONMENT_NAME_PATTERN,
	SECRET_LIMITS,
	SECRET_RESOURCE_VERSION_INITIAL,
} from '../constants/secret.constants';
import type { Secret } from '../entities/secret.entity';
import type { SecretVersion } from '../entities/secret-version.entity';

export const SECRET_BINDING_SCHEMA_ID = 'SecretBindingDto';

const SECRET_ENVIRONMENT_NAME_EXAMPLE = 'DATABASE_PASSWORD';

const secretName = z.string().nonempty().max(SECRET_LIMITS.NAME_MAX_LENGTH);
const secretDescription = z
	.string()
	.max(SECRET_LIMITS.DESCRIPTION_MAX_LENGTH)
	.optional();
const secretValue = z.string().max(SECRET_LIMITS.VALUE_MAX_BYTES);

export const createSecretSchema = contract(
	'CreateSecretDto',
	z.strictObject({
		name: secretName,
		description: secretDescription,
		value: secretValue,
	})
);

export type CreateSecretDto = z.output<typeof createSecretSchema>;

export const updateSecretSchema = contract(
	'UpdateSecretDto',
	z.strictObject({
		name: secretName.optional(),
		description: secretDescription,
	})
);

export type UpdateSecretDto = z.output<typeof updateSecretSchema>;

export const createSecretVersionSchema = contract(
	'CreateSecretVersionDto',
	z.strictObject({ value: secretValue })
);

export type CreateSecretVersionDto = z.output<typeof createSecretVersionSchema>;

export const secretBindingSchema = contract(
	SECRET_BINDING_SCHEMA_ID,
	z.strictObject({
		name: z
			.string()
			.regex(SECRET_ENVIRONMENT_NAME_PATTERN)
			.max(SECRET_LIMITS.ENVIRONMENT_NAME_MAX_LENGTH)
			.meta({ example: SECRET_ENVIRONMENT_NAME_EXAMPLE }),
		secretId: z.uuid(),
		version: z.int().min(SECRET_RESOURCE_VERSION_INITIAL).optional(),
	})
);

export type SecretBindingDto = z.output<typeof secretBindingSchema>;

export const replaceSandboxSecretBindingsSchema = contract(
	'ReplaceSandboxSecretBindingsDto',
	z.strictObject({
		bindings: z
			.array(secretBindingSchema)
			.max(SECRET_LIMITS.BINDINGS_PER_SANDBOX),
	})
);

export type ReplaceSandboxSecretBindingsDto = z.output<
	typeof replaceSandboxSecretBindingsSchema
>;

const sandboxSecretBindingMetadataSchema = contract(
	'SandboxSecretBindingMetadataDto',
	secretBindingSchema.extend({ secretVersionId: z.string() })
);

export const sandboxSecretBindingSetSchema = contract(
	'SandboxSecretBindingSetDto',
	z.object({
		sandboxId: z.string(),
		resourceVersion: z.int(),
		bindings: z.array(sandboxSecretBindingMetadataSchema),
	})
);

export type SandboxSecretBindingSetDto = z.input<
	typeof sandboxSecretBindingSetSchema
>;

export const secretVersionSchema = contract(
	'SecretVersionDto',
	z.object({
		id: z.string(),
		secretId: z.string(),
		version: z.int(),
		resourceVersion: z.int(),
		createdAt: z.iso.datetime(),
		revokedAt: nullableTimestamp,
	})
);

export type SecretVersionDto = z.input<typeof secretVersionSchema>;

export function toSecretVersionDto(entity: SecretVersion): SecretVersionDto {
	return {
		id: entity.id,
		secretId: entity.secretId,
		version: entity.version,
		resourceVersion: entity.resourceVersion,
		createdAt: entity.createdAt.toISOString(),
		revokedAt: toIsoStringOrNull(entity.revokedAt),
	};
}

export const secretSchema = contract(
	'SecretDto',
	z.object({
		id: z.string(),
		organizationId: z.string(),
		name: z.string(),
		description: z.string().nullable(),
		currentVersion: z.int(),
		resourceVersion: z.int(),
		createdAt: z.iso.datetime(),
		updatedAt: z.iso.datetime(),
	})
);

export type SecretDto = z.input<typeof secretSchema>;

export function toSecretDto(entity: Secret): SecretDto {
	return {
		id: entity.id,
		organizationId: entity.organizationId,
		name: entity.name,
		description: entity.description,
		currentVersion: entity.currentVersion,
		resourceVersion: entity.resourceVersion,
		createdAt: entity.createdAt.toISOString(),
		updatedAt: entity.updatedAt.toISOString(),
	};
}

export const secretPageSchema = cursorPage('SecretPageDto', secretSchema);

export type SecretPageDto = z.input<typeof secretPageSchema>;

export const secretVersionPageSchema = cursorPage(
	'SecretVersionPageDto',
	secretVersionSchema
);

export type SecretVersionPageDto = z.input<typeof secretVersionPageSchema>;
