/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitProviderType } from '@snapflow/api-client';
import { watchPathsField } from '@snapflow/schemas/application/fields/application-source.field';
import {
	gitBranchField,
	gitRemoteField,
} from '@snapflow/schemas/git-provider/fields/git-provider.field';
import {
	GitRemoteProtocol,
	parseGitRemote,
} from '@snapflow/schemas/git-provider/utils/git-remote.util';
import * as z from 'zod';
import { addFieldIssue } from '#lib/components/form/field-issues.ts';
import { joinTextLines, textLines } from '#lib/utils/text.ts';
import type { GitSourceService } from './git-source.ts';

export interface GitSourcePath {
	readonly label: string;
	readonly hint: string;
	readonly fallback: string;
	readonly field: z.ZodType<string, string>;
	readonly saved: string | null | undefined;
}

export interface GitSourceSubmission {
	readonly provider: GitProviderType | null;
	readonly values: GitSourceFormValues;
}

const gitSourceFields = z.object({
	gitProviderId: z.string(),
	repository: z.string(),
	url: z.string(),
	sshKeyId: z.string(),
	branch: z.string(),
	path: z.string(),
	watchPaths: z.string(),
	enableSubmodules: z.boolean(),
	enableLfs: z.boolean(),
});

const providerField = z.string().min(1, 'Choose a git provider');
const repositoryField = z.string().min(1, 'Choose a repository');
const branchField = z.string().min(1, 'Choose a branch').pipe(gitBranchField);
const sshKeyField = z
	.string()
	.min(1, 'Choose the SSH key that can read this repository');

export type GitSourceFormValues = z.input<typeof gitSourceFields>;

export function isSshRemote(url: string): boolean {
	return parseGitRemote(url.trim())?.protocol === GitRemoteProtocol.SSH;
}

export function gitSourceFormSchema(
	provider: GitProviderType | null,
	{ field }: GitSourcePath
) {
	return gitSourceFields.superRefine((values, context) => {
		if (provider) {
			addFieldIssue(
				context,
				'gitProviderId',
				providerField,
				values.gitProviderId
			);
			addFieldIssue(context, 'repository', repositoryField, values.repository);
		} else {
			addFieldIssue(context, 'url', gitRemoteField, values.url);
			if (isSshRemote(values.url)) {
				addFieldIssue(context, 'sshKeyId', sshKeyField, values.sshKeyId);
			}
		}
		addFieldIssue(context, 'branch', branchField, values.branch.trim());
		addFieldIssue(context, 'path', field, values.path);
		addFieldIssue(
			context,
			'watchPaths',
			watchPathsField,
			textLines(values.watchPaths)
		);
	});
}

export function gitSourceFormValues(
	service: GitSourceService,
	provider: GitProviderType | null,
	path: GitSourcePath,
	onlyProviderId: string
): GitSourceFormValues {
	const connected = provider && service[provider];
	const saved = provider ? connected : service.git;
	return {
		gitProviderId: connected?.gitProviderId ?? onlyProviderId,
		repository: connected?.repository ?? '',
		url: service.git?.url ?? '',
		sshKeyId: service.git?.sshKeyId ?? '',
		branch: saved?.branch ?? '',
		path: path.saved ?? path.fallback,
		watchPaths: joinTextLines(service.watchPaths),
		enableSubmodules: service.enableSubmodules,
		enableLfs: service.enableLfs,
	};
}

function checkoutBody(values: GitSourceFormValues) {
	const watchPaths = textLines(values.watchPaths);
	return {
		branch: values.branch.trim(),
		watchPaths: watchPaths.length > 0 ? watchPaths : null,
		enableSubmodules: values.enableSubmodules,
		enableLfs: values.enableLfs,
	};
}

export function gitProviderSourceBody(values: GitSourceFormValues) {
	return {
		...checkoutBody(values),
		gitProviderId: values.gitProviderId,
		repository: values.repository,
	};
}

export function gitSourceBody(values: GitSourceFormValues) {
	return {
		...checkoutBody(values),
		url: values.url.trim(),
		sshKeyId: isSshRemote(values.url) ? values.sshKeyId : null,
	};
}
