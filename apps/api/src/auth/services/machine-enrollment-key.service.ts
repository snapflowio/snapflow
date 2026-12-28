/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, QueryOrder } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ConflictException,
	Injectable,
	NotFoundException,
	UnauthorizedException,
} from '@nestjs/common';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { OrganizationService } from '../../organization/services/organization.service';
import type { Auth } from '../better-auth/better-auth.config';
import { InjectBetterAuth } from '../better-auth/better-auth.provider';
import {
	API_KEY_CONFIG_ID,
	ORGANIZATION_API_KEY_LIMIT,
} from '../constants/api-key.constants';
import {
	MACHINE_ENROLLMENT_KEY_CREATOR_PERMISSIONS,
	MACHINE_ENROLLMENT_KEY_PERMISSIONS,
	MachineEnrollmentKeyErrorCode,
} from '../constants/machine-enrollment-key.constants';
import { ApiKey } from '../entities/api-key.entity';
import {
	API_KEY_CREATOR_FIELD,
	API_KEY_SINGLE_USE_FIELD,
	apiKeyCreator,
	apiKeySingleUse,
} from '../utils/api-key-metadata.util';
import { ApiKeyService } from './api-key.service';
import { OrganizationAccessService } from './organization-access.service';

interface MachineEnrollmentKeyRequest {
	organizationId: string;
	userId: string;
	name: string;
	singleUse: boolean;
	expiresInSeconds: number;
}

export type CreatedMachineEnrollmentKey = Awaited<
	ReturnType<Auth['api']['createApiKey']>
>;

interface VerifiedMachineEnrollmentKey {
	id: string;
	organizationId: string;
}

function keyInvalid(): UnauthorizedException {
	return new UnauthorizedException({
		code: MachineEnrollmentKeyErrorCode.KEY_INVALID,
		message: 'The enrollment key is invalid, expired or revoked',
	});
}

function keyUsed(): ConflictException {
	return new ConflictException({
		code: MachineEnrollmentKeyErrorCode.KEY_USED,
		message:
			'The enrollment key already enrolled its machine or was disabled; create a new one',
	});
}

@Injectable()
export class MachineEnrollmentKeyService {
	constructor(
		@InjectBetterAuth() private readonly auth: Auth,
		private readonly entityManager: EntityManager,
		private readonly apiKeys: ApiKeyService,
		private readonly organizations: OrganizationService,
		private readonly access: OrganizationAccessService
	) {}

	async create(
		request: MachineEnrollmentKeyRequest
	): Promise<CreatedMachineEnrollmentKey> {
		await this.apiKeys.assertCanCreate(request.organizationId);
		return this.auth.api.createApiKey({
			body: {
				configId: API_KEY_CONFIG_ID.MACHINE_ENROLLMENT,
				organizationId: request.organizationId,
				userId: request.userId,
				name: request.name,
				expiresIn: request.expiresInSeconds,
				permissions: {
					machine: [...MACHINE_ENROLLMENT_KEY_PERMISSIONS.machine],
				},
				metadata: {
					[API_KEY_CREATOR_FIELD]: request.userId,
					[API_KEY_SINGLE_USE_FIELD]: request.singleUse,
				},
			},
		});
	}

	list(organizationId: string): Promise<ApiKey[]> {
		return this.entityManager.fork().find(
			ApiKey,
			{
				referenceId: organizationId,
				configId: API_KEY_CONFIG_ID.MACHINE_ENROLLMENT,
			},
			{
				orderBy: { createdAt: QueryOrder.DESC },
				limit: ORGANIZATION_API_KEY_LIMIT,
			}
		);
	}

	async authorizedCreators(
		organizationId: string,
		keys: readonly ApiKey[]
	): Promise<ReadonlySet<string>> {
		const authorized = new Set<string>();
		const creators = new Set(
			keys.flatMap((key) => apiKeyCreator(key.metadata) ?? [])
		);
		for (const creator of creators) {
			if (
				await this.access.creatorAuthorized(
					organizationId,
					creator,
					MACHINE_ENROLLMENT_KEY_CREATOR_PERMISSIONS
				)
			) {
				authorized.add(creator);
			}
		}
		return authorized;
	}

	async revoke(organizationId: string, keyId: string): Promise<void> {
		const deleted = await this.apiKeys.delete(
			organizationId,
			API_KEY_CONFIG_ID.MACHINE_ENROLLMENT,
			keyId
		);
		if (deleted) return;
		throw new NotFoundException({
			code: MachineEnrollmentKeyErrorCode.KEY_NOT_FOUND,
			message: 'Enrollment key not found',
		});
	}

	async verify(token: string): Promise<VerifiedMachineEnrollmentKey> {
		const verification = await this.apiKeys.verify(
			token,
			API_KEY_CONFIG_ID.MACHINE_ENROLLMENT
		);
		if (!verification.valid) {
			throw verification.disabled ? keyUsed() : keyInvalid();
		}
		const { id, referenceId, metadata } = verification.key;
		if (
			!(await this.access.creatorAuthorized(
				referenceId,
				apiKeyCreator(metadata),
				MACHINE_ENROLLMENT_KEY_CREATOR_PERMISSIONS
			))
		) {
			throw keyInvalid();
		}
		await this.organizations.assertActive(referenceId);
		return { id, organizationId: referenceId };
	}

	async spend(manager: EntityManager, keyId: string): Promise<void> {
		const key = await manager.findOne(
			ApiKey,
			{ id: keyId, configId: API_KEY_CONFIG_ID.MACHINE_ENROLLMENT },
			{ lockMode: LockMode.PESSIMISTIC_WRITE }
		);
		const now = await databaseNow(manager);
		if (!key || (key.expiresAt !== null && key.expiresAt <= now)) {
			throw keyInvalid();
		}
		if (key.enabled === false) throw keyUsed();
		key.lastRequest = now;
		if (apiKeySingleUse(key.metadata)) key.enabled = false;
		await manager.flush();
	}
}
