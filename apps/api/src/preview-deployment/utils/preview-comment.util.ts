/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { GitProviderType } from '@snapflow/schemas/git-provider/enums/git-provider-type.enum';
import { PreviewCommentStatus } from '../enums/preview-comment-status.enum';
import { PreviewOutcome } from '../enums/preview-outcome.enum';

export type BlockedOutcome =
	| PreviewOutcome.FORK_BLOCKED
	| PreviewOutcome.AUTHOR_BLOCKED;

interface PreviewComment {
	serviceId: string;
	name: string;
	status: PreviewCommentStatus;
	url: string | null;
	updatedAt: Date;
}

interface BlockedComment {
	outcome: BlockedOutcome;
	author: string;
	permission: string | null;
}

const COMMENT_TITLE = '### Snapflow preview deployment';
const TABLE_CELL_BREAKS = /[|\r\n]+/g;
const NO_LINK = '-';
const BLOCKED_MARKER_NAME = 'snapflow-preview-blocked';
const PREVIEW_MARKER_PREFIX = 'snapflow-preview:';

const HIDDEN_TEXT: Readonly<Record<GitProviderType, (text: string) => string>> =
	{
		[GitProviderType.GITHUB]: htmlComment,
		[GitProviderType.GITLAB]: htmlComment,
		[GitProviderType.GITEA]: htmlComment,
		[GitProviderType.BITBUCKET]: (text) => `[//]: # (${text})`,
	};

const WRITE_ROLES: Readonly<Record<GitProviderType, string>> = {
	[GitProviderType.GITHUB]: '`write`, `maintain` or `admin`',
	[GitProviderType.GITLAB]: '`developer`, `maintainer` or `owner`',
	[GitProviderType.GITEA]: '`write`, `admin` or `owner`',
	[GitProviderType.BITBUCKET]: '`write` or `admin`',
};

function htmlComment(text: string): string {
	return `<!-- ${text} -->`;
}

export function blockedCommentMarker(type: GitProviderType): string {
	return HIDDEN_TEXT[type](BLOCKED_MARKER_NAME);
}

export function previewCommentMarker(
	type: GitProviderType,
	serviceId: string
): string {
	return HIDDEN_TEXT[type](`${PREVIEW_MARKER_PREFIX}${serviceId}`);
}

export function previewComment(
	type: GitProviderType,
	{ serviceId, name, status, url, updatedAt }: PreviewComment
): string {
	const link =
		url && status !== PreviewCommentStatus.REMOVED
			? `[Open preview](${url})`
			: NO_LINK;
	const cells = [
		name.replace(TABLE_CELL_BREAKS, ' '),
		status,
		link,
		updatedAt.toUTCString(),
	];
	return [
		previewCommentMarker(type, serviceId),
		COMMENT_TITLE,
		'',
		'| Name | Status | Preview | Updated (UTC) |',
		'| --- | --- | --- | --- |',
		`| ${cells.join(' | ')} |`,
	].join('\n');
}

export function blockedComment(
	type: GitProviderType,
	{ outcome, author, permission }: BlockedComment
): string {
	return [
		blockedCommentMarker(type),
		'### Snapflow preview deployment blocked',
		'',
		...blockedExplanation(type, { outcome, author, permission }),
	].join('\n');
}

function blockedExplanation(
	type: GitProviderType,
	{ outcome, author, permission }: BlockedComment
): string[] {
	if (outcome === PreviewOutcome.FORK_BLOCKED) {
		return [
			'This pull request comes from a fork, so it does not get a preview. A preview runs the code of the pull request, and code from outside the repository is never run.',
			'',
			'**To get a preview:** ask a maintainer to push the branch to this repository and open the pull request from there.',
		];
	}
	if (permission === null) {
		return [
			`Snapflow could not read the permission of the author \`${author}\` on this repository, and a preview needs ${WRITE_ROLES[type]}. A preview runs the code of the pull request, so only people who can write to the repository start one.`,
			'',
			'**To get a preview:** connect the git provider with an account that administers the repository, then push to this pull request again. Maintainers can also turn this check off in the preview settings of the application.',
		];
	}
	return [
		`The author \`${author}\` has the permission \`${permission}\` on this repository, and a preview needs ${WRITE_ROLES[type]}. A preview runs the code of the pull request, so only people who can write to the repository start one.`,
		'',
		'**To get a preview:** ask a maintainer for write access, then push to this pull request again. Maintainers can also turn this check off in the preview settings of the application.',
	];
}
