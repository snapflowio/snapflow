/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	DEFAULT_GIT_PROVIDER_URL,
	GIT_PROVIDER_LIMITS,
	GIT_PROVIDER_MESSAGES,
} from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import {
	GitProviderType,
	gitProviderTypeSchema,
} from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import {
	gitClientIdField,
	gitClientSecretField,
	githubOrganizationField,
	githubUrlField,
	gitNamespaceField,
	gitProviderNameField,
	gitProviderUrlField,
} from '@snapflow/schemas/git-provider/fields/git-provider.field';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import type { GitProvider } from '../entities/git-provider.entity';
import { managesGitProvider } from '../utils/git-provider-access.util';

const timestamp = z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE });

const sharedField = z.boolean().meta({
	description:
		'Whether every member may use the provider. Otherwise only the person who added it and the owners and admins see it.',
});

const namespacesField = z
	.array(gitNamespaceField)
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_NAMESPACES)
	.meta({
		description:
			'GitLab groups, Gitea organizations or the Bitbucket workspace repositories are limited to; empty allows every repository the account can read',
		example: ['acme/platform'],
	});

export const gitProviderSchema = contract(
	'GitProvider',
	z.object({
		id: z.uuid(),
		type: gitProviderTypeSchema,
		name: z.string(),
		url: z.string(),
		sharedWithOrganization: sharedField,
		canManage: z.boolean().meta({
			description:
				'Whether the caller may change, connect, share or delete the provider',
		}),
		connected: z.boolean().meta({
			description:
				'Whether Snapflow can read repositories. When false, connect the provider.',
		}),
		account: z.string().nullable().meta({
			description: 'Account the provider is connected to',
		}),
		namespaces: namespacesField,
		clientId: z.string().meta({
			description: 'OAuth client ID, or the ID of the GitHub App',
		}),
		appUrl: z
			.string()
			.nullable()
			.meta({ description: 'Page of the GitHub App' }),
		installationUrl: z.string().nullable().meta({
			description: 'GitHub page to choose the repositories the app may read',
		}),
		createdAt: timestamp,
		updatedAt: timestamp,
	})
);

export type GitProviderDto = z.input<typeof gitProviderSchema>;

export function toGitProviderDto(
	provider: GitProvider,
	authContext: OrganizationAuthContext
): GitProviderDto {
	return {
		id: provider.id,
		type: provider.type,
		name: provider.name,
		url: provider.url,
		sharedWithOrganization: provider.sharedWithOrganization,
		canManage: managesGitProvider(authContext, provider),
		connected:
			provider.installationId !== null || provider.encryptedTokens !== null,
		account: provider.account,
		namespaces: provider.namespaces,
		clientId: provider.clientId,
		appUrl: provider.appUrl,
		installationUrl: provider.installationUrl,
		createdAt: provider.createdAt.toISOString(),
		updatedAt: provider.updatedAt.toISOString(),
	};
}

const oauthClientFields = {
	name: gitProviderNameField,
	clientId: gitClientIdField,
	clientSecret: gitClientSecretField,
	sharedWithOrganization: sharedField.default(false),
};

export const createGitProviderSchema = contract(
	'CreateGitProvider',
	z.discriminatedUnion('type', [
		z.strictObject({
			...oauthClientFields,
			type: z.literal(GitProviderType.GITLAB),
			url: gitProviderUrlField.default(
				DEFAULT_GIT_PROVIDER_URL[GitProviderType.GITLAB]
			),
			namespaces: namespacesField.default([]),
		}),
		z.strictObject({
			...oauthClientFields,
			type: z.literal(GitProviderType.GITEA),
			url: gitProviderUrlField.default(
				DEFAULT_GIT_PROVIDER_URL[GitProviderType.GITEA]
			),
			namespaces: namespacesField.default([]),
		}),
		z.strictObject({
			...oauthClientFields,
			type: z.literal(GitProviderType.BITBUCKET),
			url: z
				.literal(DEFAULT_GIT_PROVIDER_URL[GitProviderType.BITBUCKET])
				.default(DEFAULT_GIT_PROVIDER_URL[GitProviderType.BITBUCKET]),
			namespaces: z
				.array(gitNamespaceField)
				.length(1)
				.meta({ description: 'The Bitbucket workspace', example: ['acme'] }),
		}),
	])
);

export type CreateGitProviderDto = z.output<typeof createGitProviderSchema>;

export const updateGitProviderSchema = contract(
	'UpdateGitProvider',
	z
		.strictObject({
			name: gitProviderNameField,
			sharedWithOrganization: sharedField,
			clientId: gitClientIdField,
			clientSecret: gitClientSecretField,
			namespaces: namespacesField,
		})
		.partial()
		.refine(
			({ clientId, clientSecret }) =>
				Boolean(clientId) === Boolean(clientSecret),
			{
				path: ['clientSecret'],
				message: GIT_PROVIDER_MESSAGES.CREDENTIALS_TOGETHER,
			}
		)
);

export type UpdateGitProviderDto = z.output<typeof updateGitProviderSchema>;

export const createGithubAppSchema = contract(
	'CreateGithubApp',
	z.strictObject({
		name: gitProviderNameField
			.optional()
			.meta({ description: 'Name in Snapflow; the app name by default' }),
		organization: githubOrganizationField.optional(),
		url: githubUrlField.default(
			DEFAULT_GIT_PROVIDER_URL[GitProviderType.GITHUB]
		),
		sharedWithOrganization: sharedField.default(false),
	})
);

export type CreateGithubAppDto = z.output<typeof createGithubAppSchema>;

export const githubAppRegistrationSchema = contract(
	'GithubAppRegistration',
	z.object({
		action: z.string().meta({
			description:
				'GitHub page to send a POST form to, in the browser that requested it',
		}),
		manifest: z.string().meta({
			description: 'Value of the form field named manifest',
		}),
	})
);

export type GithubAppRegistrationDto = z.input<
	typeof githubAppRegistrationSchema
>;

export const gitProviderConnectionSchema = contract(
	'GitProviderConnection',
	z.object({
		url: z.string().nullable().meta({
			description:
				'Page to open in this browser to grant access; null when the provider is already connected',
		}),
	})
);

export type GitProviderConnectionDto = z.input<
	typeof gitProviderConnectionSchema
>;

export const gitOauthApplicationSchema = contract(
	'GitOauthApplication',
	z.object({
		redirectUri: z.string().meta({
			description:
				'Redirect URL to enter when you create the OAuth application',
		}),
		scopes: z
			.object({
				gitlab: z.array(z.string()),
				gitea: z.array(z.string()),
				bitbucket: z.array(z.string()),
			})
			.meta({
				description:
					'Scopes to select for the OAuth application on each git server',
			}),
	})
);

export type GitOauthApplicationDto = z.input<typeof gitOauthApplicationSchema>;

export const gitProviderTestSchema = contract(
	'GitProviderTest',
	z.object({
		repositoryCount: z.int().meta({
			description: 'Repositories found in the first request',
		}),
		hasMore: z.boolean(),
	})
);

export type GitProviderTestDto = z.input<typeof gitProviderTestSchema>;
