/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';

export const gitlabUserSchema = z.object({ username: z.string() });

export const gitlabProjectsSchema = z.array(
	z.object({
		id: z.int(),
		path: z.string(),
		path_with_namespace: z.string(),
		web_url: z.url(),
		default_branch: z.string().nullish(),
		namespace: z.object({ full_path: z.string() }),
	})
);

export const gitlabBranchesSchema = z.array(z.object({ name: z.string() }));

export const gitlabCommitSchema = z.object({ message: z.string() });

export const gitlabTreeSchema = z.array(
	z.object({
		name: z.string(),
		type: z.enum(['tree', 'blob', 'commit']),
		mode: z.string(),
	})
);

export const gitlabMergeRequestSchema = z.object({
	id: z.int(),
	iid: z.int(),
	title: z.string(),
	web_url: z.string(),
	state: z.string(),
	source_branch: z.string(),
	target_branch: z.string(),
	source_project_id: z.int(),
	target_project_id: z.int(),
	sha: z.string(),
	labels: z.array(z.string()),
	author: z.object({ id: z.int(), username: z.string() }),
});

export const gitlabMemberSchema = z.object({ access_level: z.int() });

export const gitlabDiffsSchema = z.array(
	z.object({ old_path: z.string(), new_path: z.string() })
);

export const gitlabNoteSchema = z.object({ id: z.int() });

export const gitlabNotesSchema = z.array(
	z.object({
		id: z.int(),
		body: z.string(),
		system: z.boolean(),
		author: z.object({ username: z.string() }),
	})
);
