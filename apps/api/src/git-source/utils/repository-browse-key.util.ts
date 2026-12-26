/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { REPOSITORY_BROWSE } from '../constants/git-fetch.constants';
import type { RepositoryBrowseRequest } from '../schemas/repository-browse.schema';

type BrowseId = Pick<RepositoryBrowseRequest, 'id'>;

export function repositoryBrowseOutcomeKey({ id }: BrowseId): string {
	return `${REPOSITORY_BROWSE.OUTCOME_PREFIX}:${id}`;
}

export function repositoryBrowseClaimKey({ id }: BrowseId): string {
	return `${REPOSITORY_BROWSE.CLAIM_PREFIX}:${id}`;
}
