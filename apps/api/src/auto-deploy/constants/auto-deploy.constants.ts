/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';
import { DeployWebhookIgnoredReason } from '@snapflow/schemas/deployment/enums/deploy-webhook-ignored-reason.enum';
import { PreviewOutcome } from '../../preview-deployment/enums/preview-outcome.enum';

export const DEPLOY_WEBHOOK_AUDIT_ACTOR_ID = 'deploy-webhook';

export const PUSHER_MAXIMUM_LENGTH = 255;

export const MAXIMUM_SERVICES_PER_PUSH = 500;

export const CHANGED_PREVIEW_OUTCOMES: ReadonlySet<PreviewOutcome> = new Set([
	PreviewOutcome.DEPLOYED,
	PreviewOutcome.REMOVED,
]);

export const WATCH_PATH_COMPARISON_LIMIT = 10_000_000;

export const WEBHOOK_EVENT_HEADERS = [
	'x-gitea-event',
	'x-forgejo-event',
	'x-gogs-event',
	'x-github-event',
	'x-gitlab-event',
	'x-event-key',
] as const;

export const WEBHOOK_DELIVERY_HEADERS = [
	'idempotency-key',
	'x-gitea-delivery',
	'x-request-uuid',
] as const;

export const GITHUB_WEBHOOK = {
	EVENT_HEADER: 'x-github-event',
	SIGNATURE_HEADER: 'x-hub-signature-256',
	SIGNATURE_PREFIX: 'sha256=',
	SIGNATURE_PATTERN: /^sha256=[0-9a-f]{64}$/,
	SIGNATURE_ALGORITHM: 'sha256',
	BODY_LIMIT: '25mb',
} as const;

export const WEBHOOK_DELIVERY = {
	KEY_PREFIX: 'auto-deploy:delivery',
	PROCESSING_SECONDS: 300,
	REMEMBERED_SECONDS: 7 * SECONDS_PER_DAY,
} as const;

export const AUTO_DEPLOY_TITLES = {
	tag: (name: string) => `Tag pushed: ${name}`,
	image: (reference: string) => `Image pushed: ${reference}`,
	byTag: (tag: string) => `Deploy by tag: ${tag}`,
} as const;

export const IGNORED_MESSAGES: Readonly<
	Record<DeployWebhookIgnoredReason, string>
> = {
	[DeployWebhookIgnoredReason.AUTO_DEPLOY_OFF]:
		'Automatic deployments are off for this service. Turn on auto deploy in its settings to deploy on a push.',
	[DeployWebhookIgnoredReason.UNSUPPORTED_EVENT]:
		'This event does not deploy. Send push, package, merge request or pull request events to this URL.',
	[DeployWebhookIgnoredReason.SOURCE_MISMATCH]:
		'The push does not fit the source of the service: a git push deploys a git source and an image push deploys a Docker image.',
	[DeployWebhookIgnoredReason.TRIGGER_MISMATCH]:
		'The service deploys on the other kind of push. Change its trigger to choose between branch pushes and new tags.',
	[DeployWebhookIgnoredReason.BRANCH_MISMATCH]:
		'The push is for another branch than the one the service deploys.',
	[DeployWebhookIgnoredReason.REF_DELETED]:
		'The push deleted a branch or tag, so there is nothing to deploy.',
	[DeployWebhookIgnoredReason.SKIPPED_BY_COMMIT]:
		'The commit message asks to skip deployments. Push a commit without the skip keyword, or deploy the service yourself.',
	[DeployWebhookIgnoredReason.NO_WATCHED_CHANGES]:
		'The push changed no file that matches the watch paths of the service.',
	[DeployWebhookIgnoredReason.IMAGE_MISMATCH]:
		'The pushed image or tag is not the one the service runs. A service pinned to a digest never deploys on a push.',
	[DeployWebhookIgnoredReason.ALREADY_HANDLED]:
		'This push already deployed the service. Deploy the service yourself to run it again.',
	[DeployWebhookIgnoredReason.PREVIEWS_OFF]:
		'Pull request previews are off for this service. Turn them on in the preview settings of the application; Compose projects have no previews.',
};
