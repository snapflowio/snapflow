/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import * as z from 'zod';
import { PullRequestAction } from '../../preview-deployment/enums/pull-request-action.enum';
import {
	commitId,
	payloadText,
	webhookRepositorySchema,
} from './webhook-payload.schema';

export const pullRequestActionSchema = z.object({
	action: z.string(),
	changes: z.object({ base: z.unknown() }).nullish(),
});

export type PullRequestActionPayload = z.output<typeof pullRequestActionSchema>;

export const githubPullRequestActionSchema = z
	.enum(PullRequestAction)
	.exclude(['UPDATED']);

export const pullRequestSchema = z.object({
	action: githubPullRequestActionSchema,
	repository: webhookRepositorySchema,
	pull_request: z.object({
		id: z.int(),
		number: z.int(),
		title: payloadText,
		html_url: payloadText,
		user: z.object({ login: payloadText }),
		head: z.object({
			ref: payloadText,
			sha: commitId,
			repo: webhookRepositorySchema.pick({ id: true }).nullish(),
		}),
		base: z.object({ ref: payloadText }),
		labels: z.array(z.object({ name: payloadText })).nullish(),
	}),
	sender: z.object({ login: payloadText }).nullish(),
});

export type PullRequestPayload = z.output<typeof pullRequestSchema>;

export const gitlabMergeRequestHookSchema = z.object({
	object_kind: z.literal('merge_request'),
	user: z.object({ username: payloadText }).nullish(),
	project: z.object({ path_with_namespace: payloadText }),
	object_attributes: z.object({
		id: z.int(),
		iid: z.int(),
		action: z.string().nullish(),
	}),
});

export const giteaPullRequestHookSchema = z.object({
	action: z.string(),
	number: z.int(),
	pull_request: z.object({ id: z.int() }),
	repository: webhookRepositorySchema.pick({ full_name: true }),
	sender: z.object({ login: payloadText }).nullish(),
	changes: z.object({ ref: z.unknown() }).partial().nullish(),
});

export const bitbucketPullRequestHookSchema = z.object({
	pullrequest: z.object({
		id: z.int(),
		destination: z.object({
			repository: z.object({ uuid: payloadText }),
		}),
	}),
	repository: z.object({ full_name: payloadText }),
	actor: z
		.object({
			nickname: payloadText.nullish(),
			display_name: payloadText.nullish(),
		})
		.nullish(),
});
