/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import {
	ForeignKeyConstraintViolationException,
	QueryOrder,
	UniqueConstraintViolationException,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { SSH_KEY_LIMITS } from '@snapflow/schemas/ssh-key/constants/ssh-key.constants';
import { SshKeyType } from '@snapflow/schemas/ssh-key/enums/ssh-key-type.enum';
import { SSH_KEY_CREATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import type { CreateSshKeyDto, UpdateSshKeyDto } from '../dto/ssh-key.dto';
import { SshKey } from '../entities/ssh-key.entity';
import { SSH_KEY_ERRORS } from '../exceptions/ssh-key.exception';
import { generateSshKey, sshKeyMaterial } from '../utils/ssh-key-material.util';
import { SshKeyCipher } from './ssh-key-cipher.service';

@Injectable()
export class SshKeyService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: SshKeyCipher
	) {}

	list(organizationId: string): Promise<SshKey[]> {
		return this.entityManager.find(
			SshKey,
			{ organizationId },
			{ orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC } }
		);
	}

	findOne(organizationId: string, sshKeyId: string): Promise<SshKey> {
		return this.require(this.entityManager, organizationId, sshKeyId);
	}

	async create(
		organizationId: string,
		{
			name,
			description,
			type = SshKeyType.ED25519,
			privateKey,
		}: CreateSshKeyDto
	): Promise<SshKey> {
		const material = privateKey
			? sshKeyMaterial(privateKey)
			: await generateSshKey(type);
		try {
			return await this.entityManager.transactional(async (manager) => {
				await this.assertCapacity(manager, organizationId);
				const id = randomUUID();
				const key = manager.create(SshKey, {
					id,
					organizationId,
					name,
					description: description || null,
					type: material.type,
					publicKey: material.publicKey,
					fingerprint: material.fingerprint,
					encryptedPrivateKey: this.cipher.seal(
						{ id, organizationId },
						material.privateKey
					),
				});
				await manager.flush();
				return key;
			});
		} catch (error) {
			throw error instanceof UniqueConstraintViolationException
				? SSH_KEY_ERRORS.duplicate(error)
				: error;
		}
	}

	update(
		organizationId: string,
		sshKeyId: string,
		{ name, description }: UpdateSshKeyDto
	): Promise<SshKey> {
		return this.entityManager.transactional(async (manager) => {
			const key = await this.require(manager, organizationId, sshKeyId);
			key.name = name ?? key.name;
			if (description !== undefined) key.description = description || null;
			await manager.flush();
			return key;
		});
	}

	async remove(organizationId: string, sshKeyId: string): Promise<void> {
		try {
			await this.entityManager.transactional(async (manager) => {
				const key = await this.require(manager, organizationId, sshKeyId);
				await manager.remove(key).flush();
			});
		} catch (error) {
			throw error instanceof ForeignKeyConstraintViolationException
				? SSH_KEY_ERRORS.inUse(error)
				: error;
		}
	}

	async usePrivateKey(
		organizationId: string,
		sshKeyId: string
	): Promise<string> {
		const manager = this.entityManager.fork();
		const key = await this.require(manager, organizationId, sshKeyId);
		await manager.nativeUpdate(
			SshKey,
			{ id: key.id },
			{ lastUsedAt: new Date() }
		);
		return this.cipher.open(key);
	}

	private async require(
		manager: EntityManager,
		organizationId: string,
		sshKeyId: string
	): Promise<SshKey> {
		const key = await manager.findOne(SshKey, { id: sshKeyId, organizationId });
		if (!key) throw SSH_KEY_ERRORS.notFound();
		return key;
	}

	private async assertCapacity(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		await lockAdvisoryKey(
			manager,
			organizationId,
			SSH_KEY_CREATION_LOCK_NAMESPACE
		);
		const count = await manager.count(SshKey, { organizationId });
		if (count >= SSH_KEY_LIMITS.MAXIMUM_PER_ORGANIZATION) {
			throw SSH_KEY_ERRORS.limitReached();
		}
	}
}
