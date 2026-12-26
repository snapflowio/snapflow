/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { MILLISECONDS_PER_SECOND } from '@snapflow/schemas/common/constants/time.constants';
import { DEPLOYMENTS_RETAINED_PER_OWNER } from '@snapflow/schemas/deployment/constants/deployment.constants';
import { DeploymentKind } from '@snapflow/schemas/deployment/enums/deployment-kind.enum';
import { DeploymentOwnerKind } from '@snapflow/schemas/deployment/enums/deployment-owner-kind.enum';

export const DEPLOYMENTS_CONCURRENCY_PER_MACHINE = 2;
export const DEPLOYMENTS_CONCURRENCY_PER_ORGANIZATION = 5;
export const DEPLOYMENT_RUNNER_MAXIMUM_IN_FLIGHT = 200;
export const DEPLOYMENT_QUEUE_MAXIMUM_QUEUED = 25;

export const RESTORE_DEPLOYMENT_KINDS = [
	DeploymentKind.RESTORE,
	DeploymentKind.VOLUME_RESTORE,
] as const;

export const DEPLOYMENT_LEASE_SECONDS = 60;
export const DEPLOYMENT_MAXIMUM_ATTEMPTS = 5;
export const DEPLOYMENT_HEARTBEAT_MILLISECONDS = 15 * MILLISECONDS_PER_SECOND;

export const DEPLOYMENT_QUEUE_JOB = 'run-deployment-queue';
export const DEPLOYMENT_QUEUE_POLL_EXPRESSION = '*/5 * * * * *';
export const DEPLOYMENT_RETENTION_JOB = 'prune-old-deployments';
export const DEPLOYMENT_RETENTION_EXPRESSION = CronExpression.EVERY_10_MINUTES;
export const ROLLBACK_DISCARD_JOB = 'discard-removed-rollbacks';
export const ROLLBACK_DISCARD_EXPRESSION = CronExpression.EVERY_10_MINUTES;
export const DEPLOYMENT_MAINTENANCE_BATCH_SIZE = 500;
export const DEPLOYMENT_QUEUE_LIST_LIMIT = 500;

export const DEFAULT_DEPLOYMENT_TITLE = 'Deployment';
export const DEFAULT_DEPLOYMENT_DESCRIPTION = '';
export const DEPLOYMENT_INITIALIZING_LINE = 'Initializing deployment';
export const DEPLOYMENT_STEP_HEADER_PREFIX = '==> ';
export const DEPLOYMENT_FAILURE_LINE =
	'Error occurred ❌, check the logs for details.';
export const DEPLOYMENT_ERROR_FALLBACK =
	'The deployment failed because of a problem on the platform. Deploy again to retry.';
export const DEPLOYMENT_ATTEMPTS_EXHAUSTED_REASON =
	'The deployment was interrupted too many times, so it is not continued again. Deploy again to retry.';
export const DEPLOYMENT_KILLED_REASON = 'The deployment was killed';
export const DEPLOYMENT_SUPERSEDED_REASON =
	'Cancelled because a newer push started a deployment';
export const DEPLOYMENT_SERVICE_DELETED_REASON =
	'The service of this deployment was deleted';
export const DEPLOYMENT_RUN_EXPIRY_JOB = 'expire-unstarted-runs';
export const DEPLOYMENT_RUN_EXPIRY_EXPRESSION = CronExpression.EVERY_MINUTE;
export const DEPLOYMENT_RUN_START_MINUTES = 10;
export const DEPLOYMENT_RUN_SUCCEEDED_LINE = 'Finished successfully';
export const DEPLOYMENT_RUN_FAILED_REASON = 'The run failed';
export const DEPLOYMENT_RUN_INTERRUPTED_REASON =
	'The run did not finish, because the service stopped or its machine had a fault. Check that the service runs, then try again.';
export const DEPLOYMENT_RUN_SUPERSEDED_REASON =
	'Stopped because a new run started';
export const DEPLOYMENT_RUN_NOT_STARTED_REASON = `The machine did not start the run within ${DEPLOYMENT_RUN_START_MINUTES} minutes`;
export const DEPLOYMENT_SHUTDOWN_REASON =
	'The worker running this deployment shut down';
export const DEPLOYMENT_LEASE_LOST_REASON =
	'The deployment is no longer leased by this worker';
export const DEPLOYMENT_HANDED_OVER_LINE =
	'The worker running this deployment is stopping. Another worker continues it';
export const DEPLOYMENT_TAKEN_OVER_LINE =
	'The previous worker stopped before the deployment finished. Continuing it on another worker';
export const DEPLOYMENT_QUEUE_LOCK_KEY = 'deployment-queue';
export const DEPLOYMENT_HANDLER_KEY_SEPARATOR = ':';
export const ROLLBACKS_RETAINED_PER_SERVICE = DEPLOYMENTS_RETAINED_PER_OWNER;
export const ROLLBACK_DEPLOYMENT_TITLE = 'Rollback';
export const ROLLBACK_REPOSITORY_NAMESPACE = 'rollbacks';
export const ROLLBACK_IMAGE_DIGEST_ALGORITHM = 'sha256';
export const ROLLBACK_COPY = {
	JOB: 'copy-rollback-images',
	EXPRESSION: CronExpression.EVERY_30_SECONDS,
	MAXIMUM_ATTEMPTS: 3,
	RETRY_MINUTES: 10,
} as const;
export const ROLLBACK_IMAGE_LOCK = {
	KEY_PREFIX: 'rollback-images-',
	TTL_SECONDS: 60,
	WAIT_MILLISECONDS: 30 * MILLISECONDS_PER_SECOND,
} as const;
export const ROLLBACK_COPY_WITHDRAWN_REASON = 'The rollback was removed';
export const ROLLBACK_LOG = {
	saved: (version: number) => `Saved rollback version ${version}`,
	copying: 'Its images are copied into the platform registry in the background',
	copied: (version: number) =>
		`The platform registry holds the images of rollback version ${version}`,
	notSaved: (reason: string) =>
		`The new version is running, but it could not be saved for a later rollback: ${reason}`,
	notCopied: (image: string, reason: string) =>
		`Could not copy ${image} into the platform registry: ${reason}. A rollback to this version works as long as its own registry has the image.`,
	restoring: (version: number) => `Restoring rollback version ${version}`,
} as const;

export const DEPLOYMENT_OWNER_COLUMN = {
	[DeploymentOwnerKind.SERVICE]: 'serviceId',
	[DeploymentOwnerKind.PREVIEW]: 'previewDeploymentId',
	[DeploymentOwnerKind.SERVICE_BACKUP]: 'serviceBackupId',
	[DeploymentOwnerKind.VOLUME_ARCHIVE]: 'volumeArchiveId',
	[DeploymentOwnerKind.SCHEDULE]: 'scheduleId',
} as const satisfies Record<DeploymentOwnerKind, string>;

export type DeploymentOwnerColumn =
	(typeof DEPLOYMENT_OWNER_COLUMN)[DeploymentOwnerKind];
