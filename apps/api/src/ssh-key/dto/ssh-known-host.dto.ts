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
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { SshKnownHost } from '../entities/ssh-known-host.entity';
import { keyAlgorithm, keyFingerprint } from '../utils/ssh-public-key.util';

export const sshKnownHostSchema = contract(
	'SshKnownHost',
	z.object({
		id: z.uuid(),
		host: z.string().meta({ example: 'git.example.com' }),
		port: z.int(),
		algorithm: z.string().meta({ example: 'ssh-ed25519' }),
		fingerprint: z.string().meta({
			description:
				'SHA-256 fingerprint of the host key saved on the first connection; compare it with the one your server reports',
		}),
		createdAt: z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE }),
	})
);

export type SshKnownHostDto = z.input<typeof sshKnownHostSchema>;

export function toSshKnownHostDto(knownHost: SshKnownHost): SshKnownHostDto {
	return {
		id: knownHost.id,
		host: knownHost.host,
		port: knownHost.port,
		algorithm: keyAlgorithm(knownHost.publicKey),
		fingerprint: keyFingerprint(knownHost.publicKey),
		createdAt: knownHost.createdAt.toISOString(),
	};
}
