/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export const giteaUserSchema = z.object({ login: z.string() });

export const giteaRepositoriesSchema = z.array(
	z.object({
		id: z.int(),
		name: z.string(),
		full_name: z.string(),
		html_url: z.url(),
		default_branch: z.string().nullish(),
		owner: giteaUserSchema,
	})
);

export const giteaBranchesSchema = z.array(z.object({ name: z.string() }));

export const giteaCommitSchema = z.object({
	commit: z.object({ message: z.string() }),
});

const giteaContentSchema = z.object({
	name: z.string(),
	type: z.enum(['file', 'dir', 'symlink', 'submodule']),
	size: z.int(),
});

export const giteaContentsSchema = z.union([
	z.array(giteaContentSchema),
	giteaContentSchema,
]);

const giteaBranchInfoSchema = z.object({
	ref: z.string(),
	sha: z.string(),
	repo_id: z.int(),
});

export const giteaPullRequestSchema = z.object({
	id: z.int(),
	number: z.int(),
	title: z.string(),
	html_url: z.string(),
	state: z.string(),
	user: giteaUserSchema,
	labels: z.array(z.object({ name: z.string() })).nullish(),
	head: giteaBranchInfoSchema,
	base: giteaBranchInfoSchema,
});

export const giteaPermissionSchema = z.object({ permission: z.string() });

export const giteaChangedFilesSchema = z.array(
	z.object({
		filename: z.string(),
		previous_filename: z.string().nullish(),
	})
);

export const giteaCommentSchema = z.object({ id: z.int() });

export const giteaCommentsSchema = z.array(
	z.object({ id: z.int(), body: z.string(), user: giteaUserSchema })
);
