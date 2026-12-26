/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { API_KEY_NAME_MAX_LENGTH } from '@snapflow/schemas/auth/constants/api-key.constants';
import { safeDisplayString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { MACHINE_ENROLLMENT_KEY_LIFETIME_SECONDS } from '../../auth/constants/machine-enrollment-key.constants';
import type { ApiKey } from '../../auth/entities/api-key.entity';
import {
	apiKeyCreator,
	apiKeySingleUse,
} from '../../auth/utils/api-key-metadata.util';
import { nonnegativeInteger } from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { toIsoStringOrNull } from '../../common/utils/time.util';

export const createMachineEnrollmentKeySchema = contract(
	'CreateMachineEnrollmentKey',
	z.strictObject({
		name: safeDisplayString
			.nonempty()
			.max(API_KEY_NAME_MAX_LENGTH)
			.meta({ example: 'rack-a' }),
		singleUse: z.boolean().default(true).meta({
			description:
				'True for a key that enrolls one machine; false for a fleet key that enrolls any number until it expires',
		}),
		expiresIn: z
			.int()
			.min(MACHINE_ENROLLMENT_KEY_LIFETIME_SECONDS.MINIMUM)
			.max(MACHINE_ENROLLMENT_KEY_LIFETIME_SECONDS.REUSABLE_MAXIMUM)
			.optional()
			.meta({
				description: `Lifetime in seconds; defaults to ${MACHINE_ENROLLMENT_KEY_LIFETIME_SECONDS.SINGLE_USE_DEFAULT} for a single-use key and ${MACHINE_ENROLLMENT_KEY_LIFETIME_SECONDS.REUSABLE_DEFAULT} for a fleet key, at most ${MACHINE_ENROLLMENT_KEY_LIFETIME_SECONDS.SINGLE_USE_MAXIMUM} and ${MACHINE_ENROLLMENT_KEY_LIFETIME_SECONDS.REUSABLE_MAXIMUM}`,
			}),
	})
);

export type CreateMachineEnrollmentKeyDto = z.output<
	typeof createMachineEnrollmentKeySchema
>;

const machineEnrollmentKeyFields = z.object({
	id: z.uuid(),
	name: z.string().nullable(),
	start: z
		.string()
		.nullable()
		.meta({ description: 'First characters of the key, for display' }),
	singleUse: z.boolean(),
	enabled: z.boolean().meta({
		description:
			'False once a single-use key enrolled its machine, the key was disabled, or its creator can no longer enroll machines',
	}),
	expiresAt: nullableTimestamp,
	lastUsedAt: nullableTimestamp.meta({
		description: 'When the key last enrolled a machine',
	}),
	createdByUserId: z.uuid().nullable(),
	createdAt: z.iso.datetime(),
	machineCount: nonnegativeInteger.meta({
		description:
			'How many machines this key enrolled; a machine enrolled again with another key counts for that key',
	}),
});

const machineEnrollmentKeySchema = contract(
	'MachineEnrollmentKey',
	machineEnrollmentKeyFields
);

type MachineEnrollmentKeyDto = z.input<typeof machineEnrollmentKeySchema>;

export function toMachineEnrollmentKeyDto(
	key: ApiKey,
	machineCount: number,
	authorizedCreators: ReadonlySet<string>
): MachineEnrollmentKeyDto {
	const createdByUserId = apiKeyCreator(key.metadata);
	return {
		id: key.id,
		name: key.name,
		start: key.start,
		singleUse: apiKeySingleUse(key.metadata),
		enabled:
			key.enabled !== false &&
			createdByUserId !== null &&
			authorizedCreators.has(createdByUserId),
		expiresAt: toIsoStringOrNull(key.expiresAt),
		lastUsedAt: toIsoStringOrNull(key.lastRequest),
		createdByUserId,
		createdAt: key.createdAt.toISOString(),
		machineCount,
	};
}

export const createdMachineEnrollmentKeySchema = contract(
	'CreatedMachineEnrollmentKey',
	machineEnrollmentKeyFields.extend({
		key: z.string().meta({
			description: 'The secret key; it is shown only in this response',
		}),
		installCommand: z.string().meta({
			description:
				'The command that installs the host agent on a machine and enrolls it with this key',
			example:
				'curl -fsSL https://snapflow.io/install.sh | SNAPFLOW_ENROLLMENT_TOKEN=snapflow_enroll_... sh',
		}),
		windowsInstallCommand: z.string().nullable().meta({
			description:
				'The PowerShell command that installs the host agent on a Windows machine and enrolls it with this key; null while Windows machines are not offered. Windows machines are in beta',
			example:
				"$env:SNAPFLOW_ENROLLMENT_TOKEN='snapflow_enroll_...'; irm https://snapflow.io/install.ps1 | iex",
		}),
	})
);

export type CreatedMachineEnrollmentKeyDto = z.input<
	typeof createdMachineEnrollmentKeySchema
>;

export const machineEnrollmentKeyListSchema = contract(
	'MachineEnrollmentKeyList',
	z.object({ items: z.array(machineEnrollmentKeySchema) })
);

export type MachineEnrollmentKeyListDto = z.input<
	typeof machineEnrollmentKeyListSchema
>;
