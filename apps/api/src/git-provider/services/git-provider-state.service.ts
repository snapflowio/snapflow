/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { sha256Hex } from '../../common/utils/sha256.util';
import { GIT_PROVIDER_STATE } from '../constants/git-provider.constants';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import {
	type GitProviderState,
	type GitProviderStateInput,
	type GitProviderStateOf,
	type GitProviderStatePurpose,
	gitProviderStateSchema,
} from '../schemas/git-provider-state.schema';

const REDIS_EXPIRY_SECONDS = 'EX';

@Injectable()
export class GitProviderStateService {
	constructor(@InjectRedis() private readonly redis: Redis) {}

	async issue(
		authContext: OrganizationAuthContext,
		input: GitProviderStateInput
	): Promise<string> {
		const state = randomBytes(GIT_PROVIDER_STATE.BYTES).toString('base64url');
		const record: GitProviderState = {
			...input,
			organizationId: authContext.organizationId,
			userId: authContext.userId,
			sessionId: authContext.credential.id,
		};
		await this.redis.set(
			stateKey(state),
			JSON.stringify(record),
			REDIS_EXPIRY_SECONDS,
			GIT_PROVIDER_STATE.TTL_SECONDS
		);
		return state;
	}

	async consume<Purpose extends GitProviderStatePurpose>(
		authContext: OrganizationAuthContext,
		purpose: Purpose,
		state: string
	): Promise<GitProviderStateOf<Purpose>> {
		const stored = await this.redis.getdel(stateKey(state));
		if (!stored) throw GIT_PROVIDER_ERRORS.stateInvalid();
		const record = gitProviderStateSchema.parse(JSON.parse(stored));
		if (
			!hasPurpose(record, purpose) ||
			record.userId !== authContext.userId ||
			record.sessionId !== authContext.credential.id
		) {
			throw GIT_PROVIDER_ERRORS.stateInvalid();
		}
		if (record.organizationId !== authContext.organizationId) {
			throw GIT_PROVIDER_ERRORS.organizationChanged();
		}
		return record;
	}
}

function hasPurpose<Purpose extends GitProviderStatePurpose>(
	record: GitProviderState,
	purpose: Purpose
): record is GitProviderStateOf<Purpose> {
	return record.purpose === purpose;
}

function stateKey(state: string): string {
	const digest = sha256Hex(state);
	return `${GIT_PROVIDER_STATE.KEY_PREFIX}:${digest}`;
}
