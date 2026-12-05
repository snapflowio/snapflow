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
import { SSH_ACCESS } from '../constants/ssh-access.constants';
import type { SshAccess } from '../entities/ssh-access.entity';

const SSH_ACCESS_ID_EXAMPLE = '123e4567-e89b-12d3-a456-426614174000';

const sshAccessFields = z.object({
	id: z.string().meta({
		description: 'Unique identifier for the SSH access',
		example: SSH_ACCESS_ID_EXAMPLE,
	}),
	sandboxId: z.string().meta({
		description: 'ID of the sandbox this SSH access is for',
		example: SSH_ACCESS_ID_EXAMPLE,
	}),
	token: z.string().meta({
		description: 'SSH access token',
		example: 'abc123def456ghi789jkl012mno345pqr678stu901vwx234yz',
	}),
	expiresAt: z.iso.datetime().meta({
		description: 'When the SSH access expires',
		example: '2025-01-01T12:00:00.000Z',
	}),
	createdAt: z.iso.datetime().meta({
		description: 'When the SSH access was created',
		example: '2025-01-01T11:00:00.000Z',
	}),
	updatedAt: z.iso.datetime().meta({
		description: 'When the SSH access was last updated',
		example: '2025-01-01T11:00:00.000Z',
	}),
	sshCommand: z.string().meta({
		description: 'SSH command to connect to the sandbox',
		example: 'ssh -p 2222 token@edge.example.com',
	}),
	hostPublicKey: z.string().meta({
		description: 'Pinned SSH host public key presented through the Edge relay',
	}),
});

export const sshAccessSchema = contract('SshAccessDto', sshAccessFields);

export type SshAccessDto = z.input<typeof sshAccessSchema>;

export const sshAccessGrantSchema = contract(
	'SshAccessGrantDto',
	sshAccessFields.pick({
		id: true,
		sandboxId: true,
		expiresAt: true,
		createdAt: true,
	})
);

export type SshAccessGrantDto = z.input<typeof sshAccessGrantSchema>;

type SshAccessGrant = Pick<
	SshAccess,
	'id' | 'sandboxId' | 'expiresAt' | 'createdAt'
>;

export type IssuedSshAccess = SshAccessGrant &
	Pick<SshAccess, 'updatedAt'> &
	Pick<SshAccessDto, 'token'>;

function isoTimestamp(value: Date): string {
	return new Date(value).toISOString();
}

export function toSshAccessGrantDto(grant: SshAccessGrant): SshAccessGrantDto {
	return {
		id: grant.id,
		sandboxId: grant.sandboxId,
		expiresAt: isoTimestamp(grant.expiresAt),
		createdAt: isoTimestamp(grant.createdAt),
	};
}

export function toSshAccessDto(
	sshAccess: IssuedSshAccess,
	host: string,
	port: number,
	hostPublicKey: string
): SshAccessDto {
	const portOption = port === SSH_ACCESS.standardPort ? '' : `-p ${port} `;
	return {
		...toSshAccessGrantDto(sshAccess),
		token: sshAccess.token,
		updatedAt: isoTimestamp(sshAccess.updatedAt),
		sshCommand: `ssh ${portOption}${sshAccess.token}@${host}`,
		hostPublicKey,
	};
}
