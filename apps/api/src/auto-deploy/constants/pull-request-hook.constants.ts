/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { PullRequestAction } from '../../preview-deployment/enums/pull-request-action.enum';

export const GITLAB_MERGE_REQUEST_HOOK = {
	EVENT_HEADER: 'x-gitlab-event',
	EVENT: 'Merge Request Hook',
	ACTIONS: new Map<string, PullRequestAction>([
		['open', PullRequestAction.OPENED],
		['reopen', PullRequestAction.REOPENED],
		['update', PullRequestAction.UPDATED],
		['close', PullRequestAction.CLOSED],
		['merge', PullRequestAction.CLOSED],
	]),
} as const;

export const GITEA_PULL_REQUEST_HOOK = {
	EVENT_HEADERS: ['x-gitea-event', 'x-forgejo-event'],
	EVENT: 'pull_request',
	EDITED_ACTION: 'edited',
	ACTIONS: new Map<string, PullRequestAction>([
		['opened', PullRequestAction.OPENED],
		['reopened', PullRequestAction.REOPENED],
		['synchronized', PullRequestAction.SYNCHRONIZE],
		['label_updated', PullRequestAction.UPDATED],
		['label_cleared', PullRequestAction.UPDATED],
		['closed', PullRequestAction.CLOSED],
	]),
} as const;

export const BITBUCKET_PULL_REQUEST_HOOK = {
	EVENT_HEADER: 'x-event-key',
	ACTIONS: new Map<string, PullRequestAction>([
		['pullrequest:created', PullRequestAction.OPENED],
		['pullrequest:updated', PullRequestAction.UPDATED],
		['pullrequest:fulfilled', PullRequestAction.CLOSED],
		['pullrequest:rejected', PullRequestAction.CLOSED],
	]),
	EVENT_PREFIX: 'pullrequest:',
} as const;
