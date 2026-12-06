/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { CredentialPermissions } from '@snapflow/organization-access';
import { API_KEY_NAME_MAX_LENGTH } from '@snapflow/schemas/auth/constants/api-key.constants';
import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { isCredentialPermissions } from '../../organization/utils/organization-permissions.util';
import {
	API_KEY_MAX_EXPIRATION_DAYS,
	API_KEY_MIN_EXPIRATION_DAYS,
} from '../constants/api-key.constants';

const API_KEY_PERMISSIONS_EXAMPLE = {
	sandboxes: ['write'],
	snapshots: ['write', 'delete'],
};

const permissionsRecord = z.record(z.string(), z.array(z.string())).meta({
	description: 'Actions granted per resource',
	example: API_KEY_PERMISSIONS_EXAMPLE,
});

export const createApiKeySchema = contract(
	'CreateApiKeyDto',
	z.strictObject({
		name: safeDisplayString
			.nonempty()
			.max(API_KEY_NAME_MAX_LENGTH)
			.meta({ example: 'ci-deploy' }),
		expiresIn: z
			.int()
			.min(API_KEY_MIN_EXPIRATION_DAYS * SECONDS_PER_DAY)
			.max(API_KEY_MAX_EXPIRATION_DAYS * SECONDS_PER_DAY)
			.optional()
			.meta({
				description: 'Lifetime in seconds; omit for a key that does not expire',
			}),
		permissions: permissionsRecord.pipe(
			z.custom<CredentialPermissions>(isCredentialPermissions, {
				error:
					'Must grant at least one assignable action per listed resource, without duplicates',
			})
		),
	})
);

export type CreateApiKeyDto = z.output<typeof createApiKeySchema>;

export const createdApiKeySchema = contract(
	'CreatedApiKeyDto',
	z.object({
		id: z.uuid(),
		organizationId: z
			.uuid()
			.meta({ description: 'Organization the key acts for' }),
		name: z.string().nullable(),
		key: z.string().meta({
			description: 'The secret key; it is shown only in this response',
		}),
		start: z.string().nullable().meta({
			description: 'First characters of the key, for display',
		}),
		permissions: permissionsRecord,
		expiresAt: nullableTimestamp,
		createdAt: z.iso.datetime(),
	})
);

export type CreatedApiKeyDto = z.input<typeof createdApiKeySchema>;
