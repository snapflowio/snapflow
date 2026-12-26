/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TriggerType } from '@snapflow/schemas/service/enums/trigger-type.enum';
import type {
	BitbucketPushPayload,
	GitPushPayload,
} from '../schemas/git-push.schema';
import type { GitPush, PushedCommit } from '../types/deploy-event.types';

const REF_PREFIXES = {
	[TriggerType.PUSH]: 'refs/heads/',
	[TriggerType.TAG]: 'refs/tags/',
} as const satisfies Record<TriggerType, string>;

const BITBUCKET_REF_TYPES: ReadonlyMap<string, TriggerType> = new Map([
	['branch', TriggerType.PUSH],
	['tag', TriggerType.TAG],
]);

const ABSENT_COMMIT_PATTERN = /^0+$/;

export function gitPush(payload: GitPushPayload): GitPush {
	const refType = payload.ref.startsWith(REF_PREFIXES[TriggerType.TAG])
		? TriggerType.TAG
		: TriggerType.PUSH;
	return {
		refType,
		refName: payload.ref.slice(REF_PREFIXES[refType].length),
		commit: isAbsent(payload.after) ? null : pushedCommit(payload),
		previousCommitId: payload.before ?? null,
		changedFiles: changedFiles(payload),
		pusher:
			payload.pusher?.login ||
			payload.pusher?.name ||
			payload.user_username ||
			null,
	};
}

export function bitbucketPushes({
	push,
	actor,
}: BitbucketPushPayload): GitPush[] {
	return push.changes.flatMap(({ new: pushed, old: previous }) => {
		const ref = pushed ?? previous;
		const refType = ref && BITBUCKET_REF_TYPES.get(ref.type);
		if (!ref || !refType) return [];
		return {
			refType,
			refName: ref.name,
			commit: pushed
				? { id: pushed.target.hash, message: pushed.target.message ?? null }
				: null,
			previousCommitId: previous?.target.hash ?? null,
			changedFiles: null,
			pusher: actor?.nickname || actor?.display_name || null,
		};
	});
}

function pushedCommit({
	after,
	checkout_sha: checkedOut,
	head_commit: head,
	commits,
}: GitPushPayload): PushedCommit {
	const id = head?.id ?? checkedOut ?? after;
	const commit = head ?? commits?.find((candidate) => candidate.id === id);
	return { id, message: commit?.message ?? null };
}

function changedFiles({
	before,
	forced,
	commits,
	total_commits: total,
	total_commits_count: totalCount,
}: GitPushPayload): string[] | null {
	const announced = total ?? totalCount ?? 0;
	if (
		forced ||
		!before ||
		isAbsent(before) ||
		!commits?.length ||
		announced > commits.length
	) {
		return null;
	}
	const files = new Set<string>();
	for (const { added, modified, removed } of commits) {
		if (!added || !modified || !removed) return null;
		for (const file of [...added, ...modified, ...removed]) files.add(file);
	}
	return [...files];
}

function isAbsent(id: string): boolean {
	return ABSENT_COMMIT_PATTERN.test(id);
}
