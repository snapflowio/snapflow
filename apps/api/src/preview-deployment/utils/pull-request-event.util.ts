/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { GitPullRequest } from '../../git-provider/types/git-pull-request.types';
import type { PullRequestAction } from '../enums/pull-request-action.enum';
import type { PullRequestEvent } from '../types/pull-request.types';

interface PullRequestOccurrence {
	action: PullRequestAction;
	repository: string;
	sender: string | null;
}

export function providerPullRequestEvent(
	{ author, open, ...pullRequest }: GitPullRequest,
	occurrence: PullRequestOccurrence
): PullRequestEvent {
	return {
		...pullRequest,
		...occurrence,
		author: author.name,
		authorId: author.id,
	};
}
