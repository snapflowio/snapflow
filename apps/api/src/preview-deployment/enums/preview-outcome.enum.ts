/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum PreviewOutcome {
	DEPLOYED = 'deployed',
	REMOVED = 'removed',
	UNCHANGED = 'unchanged',
	LABEL_MISSING = 'label_missing',
	LIMIT_REACHED = 'limit_reached',
	SKIPPED_BY_COMMIT = 'skipped_by_commit',
	NO_WATCHED_CHANGES = 'no_watched_changes',
	FORK_BLOCKED = 'fork_blocked',
	AUTHOR_BLOCKED = 'author_blocked',
}
