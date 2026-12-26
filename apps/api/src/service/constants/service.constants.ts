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
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import { DeploymentStatus } from '@snapflow/schemas/deployment/enums/deployment-status.enum';
import { ServiceStatus } from '@snapflow/schemas/service/enums/service-status.enum';
import { MACHINE_UNAVAILABLE_GRACE_MINUTES } from '../../workload/constants/workload.constants';

export const SERVICE_DEFAULT_REPLICAS = 1;

export const SERVICE_REFRESH_TOKEN_BYTES = 16;

export const SERVICE_REFRESH_TOKEN_ENCODING = 'base64url';

export const SERVICE_REFRESH_TOKEN_PATTERN = /^[\w-]{22}$/;

export const DEPLOYMENT_SERVICE_STATUS: Readonly<
	Record<DeploymentStatus, ServiceStatus | null>
> = {
	[DeploymentStatus.QUEUED]: null,
	[DeploymentStatus.RUNNING]: ServiceStatus.RUNNING,
	[DeploymentStatus.DONE]: ServiceStatus.DONE,
	[DeploymentStatus.ERROR]: ServiceStatus.ERROR,
	[DeploymentStatus.CANCELLED]: ServiceStatus.IDLE,
};

export const SERVICE_DEPLOYMENT_TITLES = {
	DEPLOY: 'Manual deployment',
	REDEPLOY: 'Rebuild deployment',
	RELOCATE: 'Environment relocation',
	MOVED: 'Moved to another environment',
	MACHINE_LOST: 'Moved because the machine went offline',
	WEBHOOK: 'Webhook deployment',
} as const;

export const SERVICE_VARIABLE = {
	URL: 'SNAPFLOW_URL',
	DEPLOY_URL: 'SNAPFLOW_DEPLOY_URL',
	BRANCH: 'SNAPFLOW_BRANCH',
	COMMIT: 'SNAPFLOW_COMMIT',
} as const;

export const SERVICE_SOURCE_VARIABLES = [
	SERVICE_VARIABLE.BRANCH,
	SERVICE_VARIABLE.COMMIT,
] as const;

export const DEPLOYMENT_READINESS_TIMEOUT_SECONDS = 300;

export const BASIC_AUTH_BCRYPT_COST = 10;

export const SERVICE_ROLLOUT_POLL_MILLISECONDS = 2 * MILLISECONDS_PER_SECOND;
export const NEW_VERSION_STEADY_SECONDS = 5;
export const NEW_VERSION_RESTART_LIMIT = 5;
export const HEALTH_CHECK_PROGRESS_MILLISECONDS = 15 * MILLISECONDS_PER_SECOND;
const ENVIRONMENT_NAME_TTL_SECONDS = 5;
export const ENVIRONMENT_NAME_TTL_MILLISECONDS =
	ENVIRONMENT_NAME_TTL_SECONDS * MILLISECONDS_PER_SECOND;
export const SERVICE_DESTROY_SETTLE_SECONDS = 120;
export const SERVICE_STATE_SETTLE_SECONDS = 90;
export const SERVICE_ROLLOUT_LOCK = {
	keyPrefix: 'service-rollout-',
	ttlSeconds: 60,
} as const;
export const SERVICE_ROLLOUT_MAXIMUM_RECOVERIES = 5;
export const SERVICE_ROLLOUT_MAXIMUM_RESTORES = 20;
export const SERVICE_ROLLOUT_RECOVERY_JOB = 'recover-service-rollouts';
export const SERVICE_ROLLOUT_RECOVERY_EXPRESSION =
	CronExpression.EVERY_30_SECONDS;
export const SERVICE_ROLLOUT_RECOVERY_BATCH_SIZE = 20;
export const SERVICE_RUNTIME_STATE_RECONCILIATION = {
	JOB: 'reconcile-service-runtime-states',
	EXPRESSION: CronExpression.EVERY_10_SECONDS,
	BATCH_SIZE: 100,
	OVERLAP_SECONDS: 30,
} as const;
export const SERVICE_ROLLOUT_SHUTDOWN_REASON =
	'The rollout stopped because this server stopped or lost its lock';
export const SERVICE_ROLLOUT_TAKEN_OVER_REASON =
	'Another server took over the rollout';
export const SERVICE_ROLLOUT_ATTRIBUTES = { 'service.rollout': true } as const;

export const SERVICE_DATA_VOLUME_NAME_SUFFIX = '-data';

export const SERVICE_IMAGE_DOWNLOAD_SILENCE_SECONDS = 15 * SECONDS_PER_MINUTE;

export const SERVICE_FAILED_OUTPUT_LINES = 50;

function backupTime(completedAt: Date | null): string {
	return completedAt ? ` from ${completedAt.toISOString()}` : '';
}

export const SERVICE_ROLLOUT_ROOM_WAIT_MINUTES = 5;

export const SERVICE_ROLLOUT_LOG = {
	recreate:
		'Strategy: recreate (stop the running version, then start the new one)',
	rolling:
		'Strategy: rolling (start the new version before stopping the old one)',
	rollingFallback:
		'The machine or quota cannot hold both versions at once, falling back to recreate',
	waitingForRollout:
		'Another change of this service is still running. Waiting until it finishes',
	resuming: 'Continuing the interrupted rollout',
	placed: (replicas: number, machineId: string) =>
		`Created ${replicas} replica(s) on machine ${machineId}`,
	waitingReady: 'Waiting for the new version to become ready',
	waitingHealthCheck: (container: string, check: string) =>
		`Waiting for health check: ${container} (${check})`,
	noHealthCheck: (container: string) =>
		`${container} has no health check, domain or TCP port to probe, so it counts as ready once it has run ${NEW_VERSION_STEADY_SECONDS} seconds without a restart`,
	stillWaitingHealthCheck: (containers: readonly string[], seconds: number) =>
		`Waiting for health check: ${containers.join(', ')} not answering yet after ${seconds}s`,
	healthCheckPassed: (container: string, seconds: number) =>
		`Health check passed: ${container} answered after ${seconds}s`,
	ready: 'The new version is ready',
	drainingPrevious: 'Letting the previous version finish its open requests',
	stoppingPrevious: (count: number) =>
		`Stopping ${count} workload(s) of the previous version`,
	previousStopped: 'The previous version is stopped',
	savingDataToMove:
		'The service moves to another machine. Backing up its data one last time',
	usingLatestBackup: (completedAt: Date | null) =>
		`The old machine is offline. Using the latest data backup${backupTime(completedAt)}; changes after it are lost`,
	usingReleasedBackup: (completedAt: Date | null) =>
		`The disk of this service was released because the balance ran out. Using its last data backup${backupTime(completedAt)}`,
	copyingDataAgain: (completedAt: Date | null) =>
		`The last copy of the data did not finish. Copying the data backup${backupTime(completedAt)} again`,
	movingData: (machineId: string) => `Copying the data to machine ${machineId}`,
	dataMoved: 'The data is on the new machine',
	awaitingData: 'Waiting until the data volume is ready',
	growingData: (sizeGiB: number) =>
		`The data volume grows to ${sizeGiB} GiB as soon as the running version has stopped`,
	savingData:
		'The new version may change the data format. Backing up the data first',
	dataSaved: 'The data is backed up',
	downloadingImage: (image: string) => `Downloading ${image}`,
	downloadingImageAhead: (image: string) =>
		`Downloading ${image} while the running version keeps serving`,
	imageDownloaded: 'The image is on the machine',
	failedOutput: 'The last lines the new version wrote:',
	noFailedOutput: 'The new version wrote no logs',
	containerNotReady: (name: string, condition: string) =>
		`Container ${name} did not become ready (${condition}). Its last lines:`,
	noContainerOutput: 'The container wrote no logs',
	restoringData: 'Putting the data back to the backup from before the upgrade',
	dataRestored: 'The data is back',
	restoringPrevious:
		'The new version failed. Bringing the previous version back',
	previousRestored: 'The previous version is running again',
	restoreFailed: (reason: string) =>
		`The previous version could not be brought back: ${reason}`,
	restoreRetried: 'Trying again in the background',
	unusedDataDiscarded:
		'The machine had no room for the first start. The unused data volume is removed, so the next deployment can use another machine',
	previousNotRestorable:
		'There is no previous version that can be brought back',
	routing: 'Routing the domains and ports of the service to the new version',
	routed: 'The domains and ports of the service route to the new version',
	finishedLater: (reason: string) =>
		`The new version is running, but the rollout could not be finished yet: ${reason} Trying again in the background`,
} as const;

export const LOST_MACHINE_RELOCATION = {
	JOB: 'relocate-services-of-lost-machines',
	EXPRESSION: CronExpression.EVERY_MINUTE,
	LOCK_TTL_SECONDS: SECONDS_PER_MINUTE,
	BATCH_SIZE: 20,
	GRACE_MINUTES: MACHINE_UNAVAILABLE_GRACE_MINUTES,
	DATA_GRACE_MINUTES: 60,
	RETRY_MINUTES: 30,
} as const;

export const SERVICE_REDIRECT_MAXIMUM_PROGRAM_SIZE = 1_000;

export const SERVICE_ACCESS_SESSION_SECONDS = SECONDS_PER_HOUR;
