/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { InjectRedis } from '@nestjs-modules/ioredis';
import { Redis } from 'ioredis';
import { sha256Hex } from '../../common/utils/sha256.util';
import { ENCRYPTED_RECORD_KIND } from '../../infra/encryption/constants/encryption.constants';
import type { EncryptionContext } from '../../infra/encryption/schemas/encryption.schema';
import { EnvelopeEncryptionService } from '../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealRequiredText,
} from '../../infra/encryption/utils/sealed-text.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { REPOSITORY_BROWSE } from '../constants/git-fetch.constants';
import { GIT_SOURCE_ERRORS } from '../exceptions/git-source.exception';
import type { RepositoryBrowseRequest } from '../schemas/repository-browse.schema';
import {
	type RepositoryContents,
	repositoryContentsSchema,
} from '../schemas/repository-contents.schema';

const REDIS_EXPIRY_SECONDS = 'EX';

export type RepositoryBrowseSubject = Pick<
	RepositoryBrowseRequest,
	'organizationId' | 'url' | 'commit' | 'filePath'
>;

@Injectable()
export class RepositoryBrowseCache {
	constructor(
		@InjectRedis() private readonly redis: Redis,
		private readonly encryption: EnvelopeEncryptionService,
		private readonly locks: RedisLockProvider
	) {}

	async readThrough(
		subject: RepositoryBrowseSubject,
		read: () => Promise<RepositoryContents>
	): Promise<RepositoryContents> {
		const known = await this.find(subject);
		if (known) return known;
		const lease = await this.locks.acquireWithin(
			`${REPOSITORY_BROWSE.LOCK_PREFIX}:${subjectDigest(subject)}`,
			REPOSITORY_BROWSE.LOCK_TTL_SECONDS,
			REPOSITORY_BROWSE.REQUEST_TIMEOUT_MILLISECONDS
		);
		if (!lease) throw GIT_SOURCE_ERRORS.browseTimedOut();
		return this.locks.holding(
			lease,
			async () => (await this.find(subject)) ?? (await read())
		);
	}

	async find(
		subject: RepositoryBrowseSubject
	): Promise<RepositoryContents | null> {
		const sealed = await this.redis.get(resultKey(subject));
		return sealed
			? repositoryContentsSchema.parse(
					JSON.parse(openText(this.encryption, sealed, context(subject)))
				)
			: null;
	}

	async save(
		subject: RepositoryBrowseSubject,
		contents: RepositoryContents
	): Promise<void> {
		await this.redis.set(
			resultKey(subject),
			sealRequiredText(
				this.encryption,
				JSON.stringify(contents),
				context(subject)
			),
			REDIS_EXPIRY_SECONDS,
			REPOSITORY_BROWSE.RESULT_TTL_SECONDS
		);
	}
}

function resultKey(subject: RepositoryBrowseSubject): string {
	return `${REPOSITORY_BROWSE.RESULT_PREFIX}:${subjectDigest(subject)}`;
}

function subjectDigest({
	organizationId,
	url,
	commit,
	filePath,
}: RepositoryBrowseSubject): string {
	return sha256Hex(
		JSON.stringify([organizationId, url, commit, filePath ?? null])
	);
}

function context({
	organizationId,
}: RepositoryBrowseSubject): EncryptionContext {
	return {
		recordKind: ENCRYPTED_RECORD_KIND.REPOSITORY_BROWSE_RESULT,
		organizationId,
		recordId: organizationId,
	};
}
