/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import {
	commitId,
	payloadText,
	webhookRepositorySchema,
} from './webhook-payload.schema';

const filesSchema = z.array(z.string()).nullish();

const commitSchema = z.object({
	id: commitId,
	message: payloadText,
	added: filesSchema,
	modified: filesSchema,
	removed: filesSchema,
});

export const gitPushSchema = z.object({
	ref: payloadText.pipe(z.string().regex(/^refs\/(?:heads|tags)\/./)),
	before: commitId.nullish(),
	after: commitId,
	checkout_sha: commitId.nullish(),
	forced: z.boolean().nullish(),
	head_commit: commitSchema.nullish(),
	commits: z.array(commitSchema).nullish(),
	total_commits: z.int().nullish(),
	total_commits_count: z.int().nullish(),
	pusher: z
		.object({ name: payloadText.nullish(), login: payloadText.nullish() })
		.nullish(),
	user_username: payloadText.nullish(),
});

export type GitPushPayload = z.output<typeof gitPushSchema>;

export const githubPushSchema = gitPushSchema.extend({
	repository: webhookRepositorySchema,
});

const bitbucketRefSchema = z.object({
	type: z.string(),
	name: payloadText,
	target: z.object({ hash: commitId, message: payloadText.nullish() }),
});

export const bitbucketPushSchema = z.object({
	push: z.object({
		changes: z.array(
			z.object({
				new: bitbucketRefSchema.nullish(),
				old: bitbucketRefSchema.nullish(),
			})
		),
	}),
	actor: z
		.object({
			nickname: payloadText.nullish(),
			display_name: payloadText.nullish(),
		})
		.nullish(),
});

export type BitbucketPushPayload = z.output<typeof bitbucketPushSchema>;
