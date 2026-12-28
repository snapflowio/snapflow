/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { watchPathsField } from '@snapflow/schemas/application/fields/application-source.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import {
	gitBranchField,
	gitRemoteField,
	gitRepositoryField,
} from '@snapflow/schemas/git-provider/fields/git-provider.field';
import * as z from 'zod';
import type { GitSourcedService } from '../entities/git-sourced-service.entity';
import { providerSource, remoteSource } from '../utils/git-source.util';

const checkoutOptionsShape = {
	enableSubmodules: z.boolean().default(false).meta({
		description: 'Also download the submodules of the repository',
	}),
	enableLfs: z.boolean().default(false).meta({
		description: 'Also download the Git LFS files of the repository',
	}),
	watchPaths: watchPathsField.nullable().default(null),
};

export const saveGitProviderSourceShape = {
	gitProviderId: z.uuid(),
	repository: gitRepositoryField,
	branch: gitBranchField,
	...checkoutOptionsShape,
};

export type SaveGitProviderSource = z.output<
	z.ZodObject<typeof saveGitProviderSourceShape>
>;

export const saveGitSourceShape = {
	url: gitRemoteField,
	branch: gitBranchField,
	sshKeyId: z.uuid().nullable().default(null).meta({
		description:
			'SSH key to connect with; required for SSH addresses and ignored for HTTPS addresses',
	}),
	...checkoutOptionsShape,
};

export type SaveGitSource = z.output<z.ZodObject<typeof saveGitSourceShape>>;

export const gitProviderSourceSchema = contract(
	'ServiceGitProviderSource',
	z.object({
		gitProviderId: z.uuid(),
		repository: z.string(),
		branch: z.string(),
	})
);

export const gitRemoteSourceSchema = contract(
	'ServiceGitSource',
	z.object({
		url: z.string(),
		branch: z.string(),
		sshKeyId: z.uuid().nullable(),
	})
);

export const gitSourceShape = {
	github: gitProviderSourceSchema.nullable(),
	gitlab: gitProviderSourceSchema.nullable(),
	gitea: gitProviderSourceSchema.nullable(),
	bitbucket: gitProviderSourceSchema.nullable(),
	git: gitRemoteSourceSchema.nullable(),
	enableSubmodules: z.boolean(),
	enableLfs: z.boolean(),
	watchPaths: z.array(z.string()).nullable(),
	lastSourceRevision: z.string().nullable().meta({
		description: 'Commit of the last deployment; a rebuild uses it again',
	}),
};

type GitSourceFields = z.input<z.ZodObject<typeof gitSourceShape>>;

export function toGitSourceFields(sourced: GitSourcedService): GitSourceFields {
	return {
		github: providerSource(sourced, GitProviderType.GITHUB),
		gitlab: providerSource(sourced, GitProviderType.GITLAB),
		gitea: providerSource(sourced, GitProviderType.GITEA),
		bitbucket: providerSource(sourced, GitProviderType.BITBUCKET),
		git: remoteSource(sourced),
		enableSubmodules: sourced.enableSubmodules,
		enableLfs: sourced.enableLfs,
		watchPaths: sourced.watchPaths,
		lastSourceRevision: sourced.lastSourceRevision,
	};
}
