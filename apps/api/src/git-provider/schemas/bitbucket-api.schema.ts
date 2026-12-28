/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export const bitbucketRepositoriesSchema = z.object({
	values: z.array(
		z.object({
			uuid: z.string(),
			slug: z.string(),
			full_name: z.string(),
			mainbranch: z.object({ name: z.string() }).nullish(),
			links: z.object({ html: z.object({ href: z.url() }) }),
		})
	),
	next: z.string().optional(),
});

export const bitbucketBranchesSchema = z.object({
	values: z.array(z.object({ name: z.string() })),
	next: z.string().optional(),
});

const bitbucketFileSchema = z.object({ path: z.string() }).nullish();

export const bitbucketDiffstatSchema = z.object({
	values: z.array(
		z.object({ new: bitbucketFileSchema, old: bitbucketFileSchema })
	),
	next: z.string().optional(),
});

export const bitbucketCommitSchema = z.object({
	hash: z.string(),
	message: z.string(),
});

const bitbucketSourceEntrySchema = z.object({
	path: z.string(),
	type: z.enum(['commit_file', 'commit_directory']),
	size: z.int().nullish(),
	attributes: z.array(z.string()).nullish(),
});

export type BitbucketSourceEntry = z.output<typeof bitbucketSourceEntrySchema>;

export const bitbucketSourceSchema = z.object({
	values: z.array(bitbucketSourceEntrySchema),
	next: z.string().optional(),
});

export const bitbucketUserSchema = z.object({
	uuid: z.string(),
	display_name: z.string(),
	nickname: z.string().nullish(),
});

const bitbucketRepositoryReferenceSchema = z.object({ uuid: z.string() });

export const bitbucketPullRequestSchema = z.object({
	id: z.int(),
	title: z.string(),
	state: z.string(),
	author: bitbucketUserSchema,
	links: z.object({ html: z.object({ href: z.string() }) }),
	source: z.object({
		branch: z.object({ name: z.string() }),
		commit: z.object({ hash: z.string() }).nullish(),
		repository: bitbucketRepositoryReferenceSchema.nullish(),
	}),
	destination: z.object({
		branch: z.object({ name: z.string() }),
		repository: bitbucketRepositoryReferenceSchema,
	}),
});

export const bitbucketRepositoryPermissionsSchema = z.object({
	values: z.array(z.object({ permission: z.string() })),
});

export const bitbucketCommentSchema = z.object({ id: z.int() });

export const bitbucketCommentsSchema = z.object({
	values: z.array(
		z.object({
			id: z.int(),
			deleted: z.boolean().nullish(),
			content: z.object({ raw: z.string().nullish() }),
			user: z.object({ uuid: z.string() }).nullish(),
		})
	),
	next: z.string().optional(),
});
