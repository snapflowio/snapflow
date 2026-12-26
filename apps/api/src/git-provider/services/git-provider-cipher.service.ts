/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { ENCRYPTED_RECORD_KIND } from '../../infra/encryption/constants/encryption.constants';
import type { EncryptionContext } from '../../infra/encryption/schemas/encryption.schema';
import { EnvelopeEncryptionService } from '../../infra/encryption/services/envelope-encryption.service';
import {
	openText,
	sealRequiredText,
} from '../../infra/encryption/utils/sealed-text.util';
import type { GitProvider } from '../entities/git-provider.entity';
import { GIT_PROVIDER_ERRORS } from '../exceptions/git-provider.exception';
import {
	type GithubAppCredentials,
	type GitProviderTokens,
	githubAppCredentialsSchema,
	gitProviderTokensSchema,
} from '../schemas/git-provider-secret.schema';

type GitProviderIdentity = Pick<GitProvider, 'id' | 'organizationId'>;

@Injectable()
export class GitProviderCipher {
	constructor(private readonly encryption: EnvelopeEncryptionService) {}

	sealClientSecret(provider: GitProviderIdentity, secret: string): string {
		return sealRequiredText(
			this.encryption,
			secret,
			context(provider, ENCRYPTED_RECORD_KIND.GIT_PROVIDER_CREDENTIALS)
		);
	}

	clientSecret(provider: GitProvider): string {
		return openText(
			this.encryption,
			provider.encryptedCredentials,
			context(provider, ENCRYPTED_RECORD_KIND.GIT_PROVIDER_CREDENTIALS)
		);
	}

	sealGithubApp(
		provider: GitProviderIdentity,
		credentials: GithubAppCredentials
	): string {
		return this.sealClientSecret(provider, JSON.stringify(credentials));
	}

	githubApp(provider: GitProvider): GithubAppCredentials {
		return githubAppCredentialsSchema.parse(
			JSON.parse(this.clientSecret(provider))
		);
	}

	sealTokens(provider: GitProviderIdentity, tokens: GitProviderTokens): string {
		return sealRequiredText(
			this.encryption,
			JSON.stringify(tokens),
			context(provider, ENCRYPTED_RECORD_KIND.GIT_PROVIDER_TOKENS)
		);
	}

	tokens(provider: GitProvider): GitProviderTokens {
		if (provider.encryptedTokens === null) {
			throw GIT_PROVIDER_ERRORS.notConnected();
		}
		return gitProviderTokensSchema.parse(
			JSON.parse(
				openText(
					this.encryption,
					provider.encryptedTokens,
					context(provider, ENCRYPTED_RECORD_KIND.GIT_PROVIDER_TOKENS)
				)
			)
		);
	}
}

function context(
	{ id, organizationId }: GitProviderIdentity,
	recordKind: EncryptionContext['recordKind']
): EncryptionContext {
	return { recordKind, organizationId, recordId: id };
}
