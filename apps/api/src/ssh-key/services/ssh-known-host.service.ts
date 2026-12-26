/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { PUBLISHED_HOST_KEYS } from '../constants/ssh-known-host.constants';
import { SshKnownHost } from '../entities/ssh-known-host.entity';
import { SSH_KEY_ERRORS } from '../exceptions/ssh-key.exception';
import type { SshHostAddress } from '../types/ssh-host-address.types';
import { keyFingerprint } from '../utils/ssh-public-key.util';

@Injectable()
export class SshKnownHostService {
	constructor(private readonly entityManager: EntityManager) {}

	list(organizationId: string): Promise<SshKnownHost[]> {
		return this.entityManager.find(
			SshKnownHost,
			{ organizationId },
			{ orderBy: { host: QueryOrder.ASC, port: QueryOrder.ASC } }
		);
	}

	async remove(organizationId: string, knownHostId: string): Promise<void> {
		const removed = await this.entityManager.nativeDelete(SshKnownHost, {
			id: knownHostId,
			organizationId,
		});
		if (removed === 0) throw SSH_KEY_ERRORS.knownHostNotFound();
	}

	async expectedKey(
		organizationId: string,
		{ host, port }: SshHostAddress
	): Promise<string | null> {
		const published = PUBLISHED_HOST_KEYS.find(
			(candidate) => candidate.host === host && candidate.port === port
		);
		if (published) return published.publicKey;
		const known = await this.entityManager
			.fork()
			.findOne(SshKnownHost, { organizationId, host, port });
		return known?.publicKey ?? null;
	}

	async trust(
		organizationId: string,
		{ host, port }: SshHostAddress,
		publicKey: string
	): Promise<void> {
		await this.entityManager.fork().upsert(
			SshKnownHost,
			{ organizationId, host, port, publicKey },
			{
				onConflictFields: ['organizationId', 'host', 'port'],
				onConflictAction: 'ignore',
			}
		);
		const trusted = await this.expectedKey(organizationId, { host, port });
		if (trusted !== publicKey) throw hostKeyChanged(host, trusted, publicKey);
	}
}

export function hostKeyChanged(
	host: string,
	expected: string | null,
	presented: string
): Error {
	return SSH_KEY_ERRORS.hostKeyChanged(
		host,
		keyFingerprint(expected ?? ''),
		keyFingerprint(presented)
	);
}
