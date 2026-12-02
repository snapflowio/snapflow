/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { API_KEY_ERROR_CODES, defaultKeyHasher } from '@better-auth/api-key';
import type { EntityManager } from '@mikro-orm/postgresql';
import { ServiceUnavailableException } from '@nestjs/common';
import { CommonErrorCode } from '../../common/enums/common-error-code.enum';
import { commonApiError } from '../../common/utils/error/api-error.util';
import { ApiKey } from '../entities/api-key.entity';

export async function assertGenuineApiKeyRejection(
	manager: EntityManager,
	token: string,
	configId: string,
	errorCode: string | undefined
): Promise<void> {
	if (errorCode !== API_KEY_ERROR_CODES.INVALID_API_KEY.code) return;
	const stored = await manager.findOne(
		ApiKey,
		{ key: await defaultKeyHasher(token), configId, enabled: true },
		{ fields: ['expiresAt'] }
	);
	if (
		!stored ||
		(stored.expiresAt !== null && stored.expiresAt <= new Date())
	) {
		return;
	}
	throw new ServiceUnavailableException(
		commonApiError(CommonErrorCode.SERVICE_UNAVAILABLE)
	);
}
