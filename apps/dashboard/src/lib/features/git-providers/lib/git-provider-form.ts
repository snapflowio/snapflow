/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type CreateGithubApp,
	type CreateGitProvider,
	type GitProvider,
	GitProviderType,
	type UpdateGitProvider,
} from '@snapflow/api-client';
import {
	DEFAULT_GIT_PROVIDER_URL,
	GIT_PROVIDER_LIMITS,
	GIT_PROVIDER_MESSAGES,
} from '@snapflow/schemas/git-provider/constants/git-provider.constants';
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
import { addFieldIssue } from '#lib/components/form/field-issues.ts';
import type { ConfirmCopy } from '#lib/components/ui/modal/confirm.ts';
import {
	isOauthProvider,
	type OauthProviderType,
} from './git-provider-types.ts';

const NAMESPACE_SEPARATOR = /[\s,]+/;
const NAMESPACE_JOINER = ', ';

const namespacesField = z
	.array(gitNamespaceField)
	.max(
		GIT_PROVIDER_LIMITS.MAXIMUM_NAMESPACES,
		`Enter at most ${GIT_PROVIDER_LIMITS.MAXIMUM_NAMESPACES}`
	);
const workspaceField = z.tuple([gitNamespaceField], {
	error: 'Enter exactly one workspace',
});

const formFields = z.object({
	type: z.enum(GitProviderType),
	name: z.string(),
	organization: z.string(),
	url: z.string(),
	clientId: z.string(),
	clientSecret: z.string(),
	namespaces: z.string(),
	sharedWithOrganization: z.boolean(),
});

export type GitProviderFormValues = z.input<typeof formFields>;

export type OauthProviderFormValues = GitProviderFormValues & {
	type: OauthProviderType;
};

function parseNamespaces(value: string): string[] {
	return value.split(NAMESPACE_SEPARATOR).filter(Boolean);
}

function checkGithubApp(
	{ name, organization, url }: GitProviderFormValues,
	context: z.RefinementCtx
): void {
	if (name.trim()) addFieldIssue(context, 'name', gitProviderNameField, name);
	addFieldIssue(context, 'url', githubUrlField, url.trim());
	if (organization.trim()) {
		addFieldIssue(
			context,
			'organization',
			githubOrganizationField,
			organization
		);
	}
}

function checkOauthProvider(
	{ type, clientId, namespaces }: GitProviderFormValues,
	context: z.RefinementCtx
): void {
	addFieldIssue(context, 'clientId', gitClientIdField, clientId);
	addFieldIssue(
		context,
		'namespaces',
		type === GitProviderType.Bitbucket ? workspaceField : namespacesField,
		parseNamespaces(namespaces)
	);
}

function newProviderSchema() {
	return formFields.superRefine((values, context) => {
		if (!isOauthProvider(values.type)) {
			checkGithubApp(values, context);
			return;
		}
		addFieldIssue(context, 'name', gitProviderNameField, values.name);
		addFieldIssue(context, 'url', gitProviderUrlField, values.url.trim());
		addFieldIssue(
			context,
			'clientSecret',
			gitClientSecretField,
			values.clientSecret
		);
		checkOauthProvider(values, context);
	});
}

function savedProviderSchema(provider: GitProvider) {
	return formFields.superRefine((values, context) => {
		addFieldIssue(context, 'name', gitProviderNameField, values.name);
		if (!isOauthProvider(values.type)) return;
		checkOauthProvider(values, context);
		const renewed = values.clientId.trim() !== provider.clientId;
		if (renewed && !values.clientSecret.trim()) {
			context.addIssue({
				code: 'custom',
				path: ['clientSecret'],
				message: GIT_PROVIDER_MESSAGES.CREDENTIALS_TOGETHER,
			});
		}
	});
}

export function gitProviderFormSchema(provider: GitProvider | null) {
	return provider ? savedProviderSchema(provider) : newProviderSchema();
}

export function gitProviderFormValues(
	provider: GitProvider | null
): GitProviderFormValues {
	const type = provider?.type ?? GitProviderType.Github;
	return {
		type,
		name: provider?.name ?? '',
		organization: '',
		url: provider?.url ?? DEFAULT_GIT_PROVIDER_URL[type],
		clientId: provider?.clientId ?? '',
		clientSecret: '',
		namespaces: provider?.namespaces.join(NAMESPACE_JOINER) ?? '',
		sharedWithOrganization: provider?.sharedWithOrganization ?? false,
	};
}

export function isOauthValues(
	values: GitProviderFormValues
): values is OauthProviderFormValues {
	return isOauthProvider(values.type);
}

export function githubAppBody(values: GitProviderFormValues): CreateGithubApp {
	return {
		name: values.name.trim() || undefined,
		organization: values.organization.trim() || undefined,
		url: values.url.trim(),
		sharedWithOrganization: values.sharedWithOrganization,
	};
}

export function createGitProviderBody(
	values: OauthProviderFormValues
): CreateGitProvider {
	const shared = {
		name: values.name.trim(),
		clientId: values.clientId.trim(),
		clientSecret: values.clientSecret.trim(),
		sharedWithOrganization: values.sharedWithOrganization,
	};
	const namespaces = parseNamespaces(values.namespaces);
	return values.type === GitProviderType.Bitbucket
		? {
				...shared,
				type: values.type,
				namespaces: workspaceField.parse(namespaces),
			}
		: { ...shared, type: values.type, url: values.url.trim(), namespaces };
}

export function updateGitProviderBody(
	values: GitProviderFormValues
): UpdateGitProvider {
	const clientSecret = values.clientSecret.trim();
	return {
		name: values.name.trim(),
		sharedWithOrganization: values.sharedWithOrganization,
		...(isOauthProvider(values.type) && {
			namespaces: parseNamespaces(values.namespaces),
			...(clientSecret && { clientId: values.clientId.trim(), clientSecret }),
		}),
	};
}

export function deleteGitProviderCopy(provider: GitProvider): ConfirmCopy {
	return {
		title: 'Delete git provider',
		text: [
			'Are you sure you want to delete ',
			{ text: provider.name, bold: true },
			'? Snapflow can no longer read its repositories. ',
			provider.type === GitProviderType.Github &&
				'The GitHub App is uninstalled, but stays registered on GitHub until you delete it there.',
		],
		confirmLabel: 'Delete git provider',
	};
}
