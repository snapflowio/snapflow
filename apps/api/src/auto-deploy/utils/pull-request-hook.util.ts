/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import type { Request } from 'express';
import { bitbucketPullRequestId } from '../../git-provider/utils/pull-request-id.util';
import { PullRequestAction } from '../../preview-deployment/enums/pull-request-action.enum';
import { PUSHER_MAXIMUM_LENGTH } from '../constants/auto-deploy.constants';
import {
	BITBUCKET_PULL_REQUEST_HOOK,
	GITEA_PULL_REQUEST_HOOK,
	GITLAB_MERGE_REQUEST_HOOK,
} from '../constants/pull-request-hook.constants';
import { AUTO_DEPLOY_ERRORS } from '../exceptions/auto-deploy.exception';
import {
	bitbucketPullRequestHookSchema,
	giteaPullRequestHookSchema,
	gitlabMergeRequestHookSchema,
} from '../schemas/pull-request.schema';
import type { PullRequestHook } from '../types/deploy-event.types';

export function pullRequestHook(
	request: Request,
	payload: unknown
): PullRequestHook | null {
	if (
		request.get(GITLAB_MERGE_REQUEST_HOOK.EVENT_HEADER) ===
		GITLAB_MERGE_REQUEST_HOOK.EVENT
	) {
		return gitlabHook(payload);
	}
	if (
		GITEA_PULL_REQUEST_HOOK.EVENT_HEADERS.some(
			(header) => request.get(header) === GITEA_PULL_REQUEST_HOOK.EVENT
		)
	) {
		return giteaHook(payload);
	}
	const bitbucketEvent =
		request.get(BITBUCKET_PULL_REQUEST_HOOK.EVENT_HEADER) ?? '';
	if (bitbucketEvent.startsWith(BITBUCKET_PULL_REQUEST_HOOK.EVENT_PREFIX)) {
		return bitbucketHook(bitbucketEvent, payload);
	}
	return null;
}

function gitlabHook(payload: unknown): PullRequestHook {
	const hook = parsed(gitlabMergeRequestHookSchema.safeParse(payload).data);
	const { id, iid, action } = hook.object_attributes;
	return {
		providerType: GitProviderType.GITLAB,
		action: GITLAB_MERGE_REQUEST_HOOK.ACTIONS.get(action ?? '') ?? null,
		repository: hook.project.path_with_namespace,
		id: String(id),
		number: iid,
		sender: senderName(hook.user?.username),
	};
}

function giteaHook(payload: unknown): PullRequestHook {
	const hook = parsed(giteaPullRequestHookSchema.safeParse(payload).data);
	const edited =
		hook.action === GITEA_PULL_REQUEST_HOOK.EDITED_ACTION &&
		hook.changes?.ref !== undefined;
	return {
		providerType: GitProviderType.GITEA,
		action: edited
			? PullRequestAction.EDITED
			: (GITEA_PULL_REQUEST_HOOK.ACTIONS.get(hook.action) ?? null),
		repository: hook.repository.full_name,
		id: String(hook.pull_request.id),
		number: hook.number,
		sender: senderName(hook.sender?.login),
	};
}

function bitbucketHook(event: string, payload: unknown): PullRequestHook {
	const hook = parsed(bitbucketPullRequestHookSchema.safeParse(payload).data);
	const { id, destination } = hook.pullrequest;
	return {
		providerType: GitProviderType.BITBUCKET,
		action: BITBUCKET_PULL_REQUEST_HOOK.ACTIONS.get(event) ?? null,
		repository: hook.repository.full_name,
		id: bitbucketPullRequestId(destination.repository.uuid, id),
		number: id,
		sender: senderName(hook.actor?.nickname || hook.actor?.display_name),
	};
}

function parsed<Hook>(hook: Hook | undefined): Hook {
	if (!hook) throw AUTO_DEPLOY_ERRORS.payloadInvalid();
	return hook;
}

function senderName(name: string | null | undefined): string | null {
	return name ? name.slice(0, PUSHER_MAXIMUM_LENGTH) : null;
}
