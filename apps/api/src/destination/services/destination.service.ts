/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import {
	ForeignKeyConstraintViolationException,
	LockMode,
	QueryOrder,
} from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { DESTINATION_LIMITS } from '@snapflow/schemas/destination/constants/destination.constants';
import { BackupPurge } from '../../backup/entities/backup-purge.entity';
import { DESTINATION_CREATION_LOCK_NAMESPACE } from '../../common/constants/advisory-lock.constants';
import { lockAdvisoryKey } from '../../infra/database/utils/advisory-lock.util';
import type {
	CreateDestinationDto,
	TestDestinationDto,
	UpdateDestinationDto,
} from '../dto/destination.dto';
import { Destination } from '../entities/destination.entity';
import { DESTINATION_ERRORS } from '../exceptions/destination.exception';
import type { DestinationConnection } from '../types/destination.types';
import { normalizeEndpoint } from '../utils/destination-endpoint.util';
import { DestinationCipher } from './destination-cipher.service';
import { DestinationConnectionService } from './destination-connection.service';

@Injectable()
export class DestinationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: DestinationCipher,
		private readonly connections: DestinationConnectionService
	) {}

	list(organizationId: string): Promise<Destination[]> {
		return this.entityManager.find(
			Destination,
			{ organizationId },
			{ orderBy: { createdAt: QueryOrder.DESC, id: QueryOrder.DESC } }
		);
	}

	findOne(organizationId: string, destinationId: string): Promise<Destination> {
		return this.require(this.entityManager, organizationId, destinationId);
	}

	async require(
		manager: EntityManager,
		organizationId: string,
		destinationId: string,
		lockMode?: LockMode
	): Promise<Destination> {
		const destination = await manager.findOne(
			Destination,
			{ id: destinationId, organizationId },
			lockMode ? { lockMode } : {}
		);
		if (!destination) throw DESTINATION_ERRORS.notFound();
		return destination;
	}

	async test(input: TestDestinationDto): Promise<void> {
		await this.connections.verify(normalized(input));
	}

	async testStored(
		organizationId: string,
		destinationId: string
	): Promise<void> {
		const destination = await this.findOne(organizationId, destinationId);
		await this.connections.verify(this.cipher.connection(destination));
	}

	async create(
		organizationId: string,
		input: CreateDestinationDto
	): Promise<Destination> {
		const connection = normalized(input);
		await this.connections.verify(connection);
		return this.entityManager.transactional(async (manager) => {
			await this.assertCapacity(manager, organizationId);
			const destination = new Destination();
			destination.id = randomUUID();
			destination.organizationId = organizationId;
			destination.name = input.name;
			this.apply(destination, connection);
			await this.applyEncryption(destination, input);
			manager.persist(destination);
			await manager.flush();
			return destination;
		});
	}

	async update(
		organizationId: string,
		destinationId: string,
		input: UpdateDestinationDto
	): Promise<Destination> {
		const current = this.cipher.connection(
			await this.findOne(organizationId, destinationId)
		);
		const connection = normalized({
			endpoint: input.endpoint ?? current.endpoint,
			region: input.region ?? current.region,
			bucket: input.bucket ?? current.bucket,
			accessKeyId: input.accessKeyId ?? current.accessKeyId,
			secretAccessKey: input.secretAccessKey ?? current.secretAccessKey,
		});
		const reconnects = !isDeepStrictEqual(connection, current);
		if (reconnects) await this.connections.verify(connection);
		return this.entityManager.transactional(async (manager) => {
			const destination = await this.require(
				manager,
				organizationId,
				destinationId,
				LockMode.PESSIMISTIC_WRITE
			);
			destination.name = input.name ?? destination.name;
			if (reconnects) {
				if (!isDeepStrictEqual(this.cipher.connection(destination), current)) {
					throw DESTINATION_ERRORS.changed();
				}
				this.apply(destination, connection);
			}
			await this.applyEncryption(destination, input);
			await manager.flush();
			return destination;
		});
	}

	async encryptionKey(
		organizationId: string,
		destinationId: string
	): Promise<string> {
		const key = this.cipher.encryptionKey(
			await this.findOne(organizationId, destinationId)
		);
		if (!key) throw DESTINATION_ERRORS.encryptionKeyMissing();
		return key;
	}

	async remove(
		organizationId: string,
		destinationId: string,
		abandonFileDeletion: boolean
	): Promise<void> {
		try {
			await this.entityManager.transactional(async (manager) => {
				const destination = await this.require(
					manager,
					organizationId,
					destinationId,
					LockMode.PESSIMISTIC_WRITE
				);
				if (abandonFileDeletion) {
					await manager.nativeDelete(BackupPurge, { destinationId });
				}
				await manager.remove(destination).flush();
			});
		} catch (error) {
			if (!(error instanceof ForeignKeyConstraintViolationException)) {
				throw error;
			}
			const pendingDeletions = await this.entityManager
				.fork()
				.count(BackupPurge, { destinationId });
			throw pendingDeletions > 0 && !abandonFileDeletion
				? DESTINATION_ERRORS.fileDeletionPending(error)
				: DESTINATION_ERRORS.inUse(error);
		}
	}

	private apply(
		destination: Destination,
		connection: DestinationConnection
	): void {
		destination.endpoint = connection.endpoint;
		destination.region = connection.region;
		destination.bucket = connection.bucket;
		this.cipher.sealCredentials(destination, connection);
	}

	private async applyEncryption(
		destination: Destination,
		{
			encryptionEnabled = destination.encryptionEnabled,
			encryptionKey,
		}: Pick<UpdateDestinationDto, 'encryptionEnabled' | 'encryptionKey'>
	): Promise<void> {
		const stored = this.cipher.encryptionKey(destination);
		if (stored && encryptionKey && encryptionKey !== stored) {
			throw DESTINATION_ERRORS.encryptionKeyFixed();
		}
		if (!stored && (encryptionEnabled || encryptionKey)) {
			await this.cipher.sealEncryptionKey(destination, encryptionKey);
		}
		destination.encryptionEnabled = encryptionEnabled;
	}

	private async assertCapacity(
		manager: EntityManager,
		organizationId: string
	): Promise<void> {
		await lockAdvisoryKey(
			manager,
			organizationId,
			DESTINATION_CREATION_LOCK_NAMESPACE
		);
		const count = await manager.count(Destination, { organizationId });
		if (count >= DESTINATION_LIMITS.MAXIMUM_PER_ORGANIZATION) {
			throw DESTINATION_ERRORS.limitReached();
		}
	}
}

function normalized({
	endpoint,
	region,
	bucket,
	accessKeyId,
	secretAccessKey,
}: DestinationConnection): DestinationConnection {
	return {
		endpoint: normalizeEndpoint(endpoint),
		region,
		bucket,
		accessKeyId,
		secretAccessKey,
	};
}
