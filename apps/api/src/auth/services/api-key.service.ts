/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { defaultKeyHasher } from '@better-auth/api-key';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable, Logger } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { apiError } from '../../common/utils/error/api-error.util';
import { addMilliseconds } from '../../common/utils/time.util';
import { retryTransactionConflicts } from '../../infra/database/utils/serializable-transaction.util';
import {
	API_KEY_LAST_REQUEST_RESOLUTION_MILLISECONDS,
	type ApiKeyConfigId,
	ORGANIZATION_API_KEY_LIMIT,
} from '../constants/api-key.constants';
import { AuthEvents } from '../constants/auth-events.constants';
import { ApiKey } from '../entities/api-key.entity';
import { AuthErrorCode } from '../enums/auth-error-code.enum';
import { ApiKeyRevokedEvent } from '../events/api-key-revoked.event';

const VERIFIED_API_KEY_FIELDS = [
	'id',
	'name',
	'start',
	'referenceId',
	'permissions',
	'metadata',
	'projectIds',
	'enabled',
	'expiresAt',
	'lastRequest',
] as const;

export type VerifiedApiKey = Pick<
	ApiKey,
	(typeof VERIFIED_API_KEY_FIELDS)[number]
>;

export type ApiKeyVerification =
	| { valid: true; key: VerifiedApiKey }
	| { valid: false; disabled: boolean };

@Injectable()
export class ApiKeyService {
	private readonly logger = new Logger(ApiKeyService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly eventEmitter: EventEmitter2
	) {}

	async assertCanCreate(organizationId: string): Promise<void> {
		const live = await this.entityManager.fork().count(ApiKey, {
			referenceId: organizationId,
			$or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
		});
		if (live < ORGANIZATION_API_KEY_LIMIT) return;
		throw new ConflictException(
			apiError(
				AuthErrorCode.API_KEY_LIMIT_REACHED,
				`An organization can have up to ${ORGANIZATION_API_KEY_LIMIT} API keys and machine enrollment keys. Delete keys you no longer use, then try again.`
			)
		);
	}

	async verify(
		token: string,
		configId: ApiKeyConfigId
	): Promise<ApiKeyVerification> {
		const key = await this.entityManager
			.fork()
			.findOne(
				ApiKey,
				{ key: await defaultKeyHasher(token), configId },
				{ fields: VERIFIED_API_KEY_FIELDS }
			);
		const now = new Date();
		if (!key) return { valid: false, disabled: false };
		if (key.enabled === false) return { valid: false, disabled: true };
		if (key.expiresAt !== null && key.expiresAt <= now) {
			return { valid: false, disabled: false };
		}
		await this.recordRequest(key, now);
		return { valid: true, key };
	}

	async delete(
		organizationId: string,
		configId: ApiKeyConfigId,
		apiKeyId: string
	): Promise<boolean> {
		const manager = this.entityManager.fork();
		const deleted = await retryTransactionConflicts(() =>
			manager.nativeDelete(ApiKey, {
				id: apiKeyId,
				referenceId: organizationId,
				configId,
			})
		);
		if (deleted === 0) return false;
		await this.eventEmitter.emitAsync(
			AuthEvents.API_KEY_REVOKED,
			new ApiKeyRevokedEvent(apiKeyId)
		);
		return true;
	}

	private async recordRequest(
		{ id, lastRequest }: VerifiedApiKey,
		now: Date
	): Promise<void> {
		const staleBefore = addMilliseconds(
			now,
			-API_KEY_LAST_REQUEST_RESOLUTION_MILLISECONDS
		);
		if (lastRequest !== null && lastRequest > staleBefore) return;
		try {
			await this.entityManager.fork().nativeUpdate(
				ApiKey,
				{
					id,
					$or: [{ lastRequest: null }, { lastRequest: { $lte: staleBefore } }],
				},
				{ lastRequest: now }
			);
		} catch (error) {
			this.logger.warn(
				`The last use of API key ${id} could not be recorded`,
				error
			);
		}
	}
}
