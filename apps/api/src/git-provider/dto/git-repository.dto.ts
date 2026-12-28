/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { GIT_PROVIDER_LIMITS } from '@snapflow/schemas/git-provider/constants/git-provider.constants';
import {
	gitRemoteField,
	gitRepositoryField,
} from '@snapflow/schemas/git-provider/fields/git-provider.field';
import * as z from 'zod';
import { GIT_PAGE } from '../constants/git-provider.constants';

const MAXIMUM_PAGE = 10_000;

const pageField = z.coerce
	.number()
	.int()
	.min(GIT_PAGE.FIRST)
	.max(MAXIMUM_PAGE)
	.default(GIT_PAGE.FIRST)
	.meta({ description: 'Page to load; pass nextPage of the previous page' });

const searchField = z
	.string()
	.trim()
	.max(GIT_PROVIDER_LIMITS.MAXIMUM_REFERENCE_LENGTH)
	.optional()
	.meta({ description: 'Part of the name to search for' });

const nextPageField = z.int().nullable().meta({
	description: 'Page to load next, or null after the last page',
});

export const gitRepositoryQuerySchema = z.strictObject({
	search: searchField,
	page: pageField,
});

export type GitRepositoryQuery = z.output<typeof gitRepositoryQuerySchema>;

export const gitBranchQuerySchema = z.strictObject({
	repository: gitRepositoryField,
	search: searchField,
	page: pageField,
});

export type GitBranchQuery = z.output<typeof gitBranchQuerySchema>;

export const gitRepositoryPageSchema = contract(
	'GitRepositoryPage',
	z.object({
		items: z.array(
			contract(
				'GitRepository',
				z.object({
					id: z.string().meta({ description: 'ID on the git server' }),
					name: z.string(),
					owner: z.string(),
					fullName: z.string().meta({
						description: 'Value to send as repository in other requests',
						example: 'acme/storefront',
					}),
					url: z.string(),
					defaultBranch: z.string().nullable(),
				})
			)
		),
		nextPage: nextPageField,
	})
);

export type GitRepositoryPageDto = z.input<typeof gitRepositoryPageSchema>;

export const gitBranchPageSchema = contract(
	'GitBranchPage',
	z.object({
		items: z.array(contract('GitBranch', z.object({ name: z.string() }))),
		nextPage: nextPageField,
	})
);

export type GitBranchPageDto = z.input<typeof gitBranchPageSchema>;

export const listRemoteBranchesSchema = contract(
	'ListRemoteBranches',
	z.strictObject({
		url: gitRemoteField,
		sshKeyId: z.uuid().nullable().default(null).meta({
			description: 'SSH key to connect with; required for SSH addresses',
		}),
		search: searchField,
		page: pageField,
	})
);

export type ListRemoteBranchesDto = z.output<typeof listRemoteBranchesSchema>;
