/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { SSH_KEY_MESSAGES } from '@snapflow/schemas/ssh-key/constants/ssh-key.constants';
import {
	GENERATED_SSH_KEY_TYPES,
	SshKeyType,
	sshKeyTypeSchema,
} from '@snapflow/schemas/ssh-key/enums/ssh-key-type.enum';
import {
	sshKeyDescriptionField,
	sshKeyNameField,
	sshPrivateKeyField,
} from '@snapflow/schemas/ssh-key/fields/ssh-key.field';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { SshKey } from '../entities/ssh-key.entity';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

export const sshKeySchema = contract(
	'SshKey',
	z.object({
		id: z.uuid(),
		name: z.string(),
		description: z.string().nullable(),
		type: sshKeyTypeSchema,
		publicKey: z.string().meta({
			description:
				'Public key to add to the git server, as a deploy key for example',
		}),
		fingerprint: z
			.string()
			.meta({ description: 'SHA-256 fingerprint of the public key' }),
		lastUsedAt: timestamp.nullable(),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type SshKeyDto = z.input<typeof sshKeySchema>;

export function toSshKeyDto(key: SshKey): SshKeyDto {
	return {
		id: key.id,
		name: key.name,
		description: key.description,
		type: key.type,
		publicKey: key.publicKey,
		fingerprint: key.fingerprint,
		lastUsedAt: key.lastUsedAt?.toISOString() ?? null,
		createdAt: key.createdAt.toISOString(),
		updatedAt: key.updatedAt.toISOString(),
	};
}

export const createSshKeySchema = contract(
	'CreateSshKey',
	z
		.strictObject({
			name: sshKeyNameField,
			description: sshKeyDescriptionField.optional(),
			type: z
				.enum(GENERATED_SSH_KEY_TYPES)
				.optional()
				.meta({
					description: `Algorithm of a generated key; ${SshKeyType.ED25519} by default`,
				}),
			privateKey: sshPrivateKeyField.optional(),
		})
		.refine(({ type, privateKey }) => !(type && privateKey), {
			path: ['type'],
			message: SSH_KEY_MESSAGES.TYPE_WITH_PRIVATE_KEY,
		})
);

export type CreateSshKeyDto = z.output<typeof createSshKeySchema>;

export const updateSshKeySchema = contract(
	'UpdateSshKey',
	z
		.strictObject({
			name: sshKeyNameField,
			description: sshKeyDescriptionField,
		})
		.partial()
);

export type UpdateSshKeyDto = z.output<typeof updateSshKeySchema>;
