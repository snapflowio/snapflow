/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { maximumBytes } from '@snapflow/schemas/common/refinements/maximum-bytes.refinement';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	BASIC_AUTH_USERNAME_PATTERN,
	SERVICE_BASIC_AUTH_LIMITS,
	SERVICE_BASIC_AUTH_MESSAGES,
} from '@snapflow/schemas/service/constants/service-basic-auth.constants';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { ServiceBasicAuth } from '../entities/service-basic-auth.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const PASSWORD_ENCODING = 'utf8';

const username = z
	.string()
	.min(1)
	.max(SERVICE_BASIC_AUTH_LIMITS.MAXIMUM_USERNAME_LENGTH)
	.regex(
		BASIC_AUTH_USERNAME_PATTERN,
		SERVICE_BASIC_AUTH_MESSAGES.USERNAME_COLON
	)
	.check(maximumBytes(SERVICE_BASIC_AUTH_LIMITS.MAXIMUM_USERNAME_LENGTH))
	.meta({ description: 'Username visitors enter', example: 'admin' });

const password = z
	.string()
	.min(1)
	.refine(
		(value) =>
			Buffer.byteLength(value, PASSWORD_ENCODING) <=
			SERVICE_BASIC_AUTH_LIMITS.MAXIMUM_PASSWORD_BYTES,
		SERVICE_BASIC_AUTH_MESSAGES.PASSWORD_TOO_LONG
	)
	.meta({
		description:
			'Password visitors enter; stored as a bcrypt hash and never returned',
	});

export const serviceBasicAuthSchema = contract(
	'ServiceBasicAuth',
	z.object({
		id: z.string(),
		serviceId: z.string(),
		username: z.string(),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type ServiceBasicAuthDto = z.input<typeof serviceBasicAuthSchema>;

export function toServiceBasicAuthDto(
	credential: ServiceBasicAuth
): ServiceBasicAuthDto {
	return {
		id: credential.id,
		serviceId: credential.serviceId,
		username: credential.username,
		createdAt: credential.createdAt.toISOString(),
		updatedAt: credential.updatedAt.toISOString(),
	};
}

export const createServiceBasicAuthSchema = contract(
	'CreateServiceBasicAuth',
	z.strictObject({ username, password })
);

export type CreateServiceBasicAuthDto = z.output<
	typeof createServiceBasicAuthSchema
>;

export const updateServiceBasicAuthSchema = contract(
	'UpdateServiceBasicAuth',
	z.strictObject({
		username: username.optional(),
		password: password.optional(),
	})
);

export type UpdateServiceBasicAuthDto = z.output<
	typeof updateServiceBasicAuthSchema
>;
