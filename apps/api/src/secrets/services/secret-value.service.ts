/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { tenantScopedRelationKey } from '../../infra/database/utils/composite-relation-key.util';
import { Secret } from '../entities/secret.entity';
import { SecretVersion } from '../entities/secret-version.entity';
import { normalizeSecretName } from '../utils/secret-name.util';
import { SecretVersionCipherService } from './secret-version-cipher.service';

const SECRET_VALUE_ENCODING = 'utf8';

@Injectable()
export class SecretValueService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: SecretVersionCipherService
	) {}

	async currentValues(
		organizationId: string,
		names: readonly string[]
	): Promise<ReadonlyMap<string, string>> {
		if (names.length === 0) return new Map();
		const normalizedNames = [...new Set(names.map(normalizeSecretName))];
		const secrets = await this.entityManager.find(Secret, {
			organizationId,
			normalizedName: { $in: normalizedNames },
		});
		if (secrets.length === 0) return new Map();
		const versions = await this.entityManager.find(
			SecretVersion,
			{
				organizationId,
				$or: secrets.map((secret) => ({
					secretId: tenantScopedRelationKey(secret.id, organizationId),
					version: secret.currentVersion,
				})),
			},
			{ populate: ['encryptedEnvelope'], refresh: true }
		);
		const values = new Map<string, string>();
		for (const secret of secrets) {
			const version = versions.find(
				(candidate) =>
					candidate.secretId === secret.id &&
					candidate.version === secret.currentVersion
			);
			const plaintext = this.cipher.decryptLoadedVersion(
				organizationId,
				version
			);
			try {
				values.set(
					secret.normalizedName,
					plaintext.toString(SECRET_VALUE_ENCODING)
				);
			} finally {
				plaintext.fill(0);
			}
		}
		return new Map(
			names.flatMap((name) => {
				const value = values.get(normalizeSecretName(name));
				return value === undefined ? [] : [[name, value] as const];
			})
		);
	}
}
