/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PullRequestAction } from '../../preview-deployment/enums/pull-request-action.enum';
import type { PullRequestEvent } from '../../preview-deployment/types/pull-request.types';
import { PUSHER_MAXIMUM_LENGTH } from '../constants/auto-deploy.constants';
import {
	githubPullRequestActionSchema,
	type PullRequestActionPayload,
	type PullRequestPayload,
} from '../schemas/pull-request.schema';

const HANDLED_ACTIONS: ReadonlySet<string> = new Set(
	githubPullRequestActionSchema.options
);

export function isHandledPullRequestAction({
	action,
	changes,
}: PullRequestActionPayload): boolean {
	return action === PullRequestAction.EDITED
		? Boolean(changes?.base)
		: HANDLED_ACTIONS.has(action);
}

export function pullRequestEvent({
	action,
	repository,
	pull_request: pullRequest,
	sender,
}: PullRequestPayload): PullRequestEvent {
	const { head, base, labels } = pullRequest;
	return {
		action,
		repository: repository.full_name,
		id: String(pullRequest.id),
		number: pullRequest.number,
		title: pullRequest.title,
		url: pullRequest.html_url,
		author: pullRequest.user.login,
		authorId: null,
		sender: sender?.login.slice(0, PUSHER_MAXIMUM_LENGTH) ?? null,
		baseBranch: base.ref,
		branch: head.ref,
		commit: head.sha,
		fromFork: head.repo?.id !== repository.id,
		labels: (labels ?? []).map(({ name }) => name),
	};
}
