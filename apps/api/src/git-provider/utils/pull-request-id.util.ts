/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BITBUCKET_PULL_REQUEST } from '../constants/pull-request.constants';

export function bitbucketPullRequestId(
	repositoryUuid: string,
	number: number
): string {
	return `${repositoryUuid}${BITBUCKET_PULL_REQUEST.ID_SEPARATOR}${number}`;
}
