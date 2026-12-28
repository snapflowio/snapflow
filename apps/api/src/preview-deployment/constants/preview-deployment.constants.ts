/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import {
	MILLISECONDS_PER_SECOND,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { MACHINE_UNAVAILABLE_GRACE_MINUTES } from '../../workload/constants/workload.constants';
import type { PreviewDeployment } from '../entities/preview-deployment.entity';
import { PreviewOutcome } from '../enums/preview-outcome.enum';

export const PREVIEW_APP_NAME_PREFIX = 'preview-';

export const PREVIEW_WEBHOOK_AUDIT_ACTOR_ID = 'pull-request-webhook';

type PullRequestLabel = Pick<
	PreviewDeployment,
	'pullRequestNumber' | 'pullRequestTitle'
>;

export const PREVIEW_DEPLOYMENT_TITLES = {
	deploy: (pullRequest: PullRequestLabel) =>
		`Pull request #${pullRequest.pullRequestNumber}: ${pullRequest.pullRequestTitle}`,
	redeploy: (pullRequest: PullRequestLabel) =>
		`Rebuild pull request #${pullRequest.pullRequestNumber}: ${pullRequest.pullRequestTitle}`,
	recover: (pullRequest: PullRequestLabel) =>
		`Recover pull request #${pullRequest.pullRequestNumber}: its machine is no longer available`,
} as const;

export const PREVIEW_REMOVED_REASON =
	'The preview of this deployment was removed';

export const PREVIEW_WORKLOAD_SWEEP = {
	name: 'destroy-removed-previews',
	expression: CronExpression.EVERY_30_SECONDS,
	batchSize: 100,
} as const;

export const PREVIEW_RECOVERY = {
	name: 'recover-lost-previews',
	expression: CronExpression.EVERY_MINUTE,
	lockTtlSeconds: SECONDS_PER_MINUTE,
	batchSize: 20,
	graceMinutes: MACHINE_UNAVAILABLE_GRACE_MINUTES,
	retryHours: 6,
} as const;

export const OPEN_PULL_REQUEST_STATE = 'open';

export const CLOSED_PULL_REQUEST_SWEEP = {
	name: 'remove-closed-previews',
	expression: CronExpression.EVERY_10_MINUTES,
	intervalMinutes: 60,
	batchSize: 100,
} as const;

export const PREVIEW_BLOCKED_COMMENT_LOCK = {
	keyPrefix: 'preview-blocked-comment-',
	ttlSeconds: 60,
	waitMilliseconds: 30 * MILLISECONDS_PER_SECOND,
} as const;

export const PREVIEW_STEPS = {
	BUILD: 'Building the image',
	ROLLOUT: 'Rolling out',
	POST_DEPLOY: 'Running the post-deployment command',
} as const;

export const PREVIEW_LOG = {
	source: (number: number, branch: string, commit: string) =>
		`Pull request #${number}, branch ${branch}, commit ${commit}`,
	isolated:
		'The preview gets its own variables and the file mounts of the service. It has no service variables and no data volume, so volume mounts start empty',
	routing: (url: string) => `Routing ${url} to the new version`,
	routed: (url: string) => `The preview is available at ${url}`,
	routesKept: 'The previous version still had open requests and is stopped now',
	commentFailed: (reason: string) =>
		`Could not update the comment on the pull request: ${reason}`,
} as const;

export const PREVIEW_OUTCOME_MESSAGES: Readonly<
	Record<PreviewOutcome, string>
> = {
	[PreviewOutcome.DEPLOYED]: 'A preview deployment is queued.',
	[PreviewOutcome.REMOVED]: 'The preview was removed.',
	[PreviewOutcome.UNCHANGED]:
		'This event does not change the preview of the pull request.',
	[PreviewOutcome.LABEL_MISSING]:
		'The pull request has none of the labels the application asks for. Add one of them to get a preview.',
	[PreviewOutcome.LIMIT_REACHED]:
		'The application has as many previews as its limit allows. Delete a preview or raise the limit, then push to the pull request again.',
	[PreviewOutcome.SKIPPED_BY_COMMIT]:
		'The title of the pull request or its last commit asks to skip deployments. Push a commit without the skip keyword to get a preview.',
	[PreviewOutcome.NO_WATCHED_CHANGES]:
		'The pull request changes none of the files in the watch paths of the application. Change a watched file or the watch paths, then push to the pull request again.',
	[PreviewOutcome.FORK_BLOCKED]:
		'Pull requests from forks get no preview. Push the branch to the repository itself to get one.',
	[PreviewOutcome.AUTHOR_BLOCKED]:
		'The author of the pull request cannot write to the repository. Give them write access, or turn the check off in the preview settings.',
};
