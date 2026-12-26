/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';
import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';

export const BUILDER_RESOURCES = {
	cpu: 2,
	memory: 4,
	disk: 26,
	gpu: 0,
} as const;

export const SOURCE_READER_RESOURCES = {
	cpu: 1,
	memory: 1,
	disk: 14,
	gpu: 0,
} as const;

export const BUILD_TIMEOUT_MINUTES = 60;
export const BUILD_TIMEOUT_SECONDS = BUILD_TIMEOUT_MINUTES * SECONDS_PER_MINUTE;
export const BUILD_GRACE_SECONDS = 15 * SECONDS_PER_MINUTE;

export const BUILD_CAPACITY_WAIT_MINUTES = 15;

export const BUILD_REPOSITORY_NAMESPACE = 'builds';
export const BUILD_DIGEST_ALGORITHM = 'sha256';
export const BUILD_SECRETS_DIGEST_DOMAIN = 'build-secrets';
export const BUILD_INPUTS_DIGEST_DOMAIN = 'build-inputs';

export const BUILD_WORKLOAD_ATTRIBUTES = {
	'workload.source': 'build',
} as const;

export const BUILD_SETTLEMENT_JOB = 'settle-abandoned-builds';
export const BUILD_SETTLEMENT_EXPRESSION = CronExpression.EVERY_MINUTE;
export const BUILD_IMAGE_RETENTION_JOB = 'prune-build-images';
export const BUILD_IMAGE_RETENTION_EXPRESSION = CronExpression.EVERY_HOUR;
export const BUILD_DATA_RETENTION_JOB = 'prune-build-data';
export const BUILD_DATA_RETENTION_EXPRESSION = CronExpression.EVERY_DAY_AT_3AM;
export const BUILD_DATA_RETENTION_LOCK = {
	KEY: 'prune-build-data-lock',
	TTL_SECONDS: 5 * SECONDS_PER_MINUTE,
} as const;
export const BUILD_MAINTENANCE_BATCH_SIZE = 100;
export const BUILD_IMAGES_RETAINED_PER_SERVICE = 2;

export const BUILD_ABANDONED_REASON =
	'The deployment stopped waiting for the build';

export const BUILD_LOG = {
	source: {
		commit: (commit: string) => `commit ${commit}`,
		archive: 'the uploaded zip file',
		dockerfile: 'the saved Dockerfile',
	},
	placing: (kind: string, source: string) =>
		`Reserving a builder with ${BUILDER_RESOURCES.cpu} vCPUs, ${BUILDER_RESOURCES.memory} GiB of memory and ${BUILDER_RESOURCES.disk} GiB of disk for ${source} (${kind})`,
	started: `Building the image. It may take up to ${BUILD_TIMEOUT_MINUTES} minutes`,
	reattached:
		'The build started before the interruption. Waiting for its result instead of building again',
	startingAgain: (reason: string) => `${reason} Starting the build again`,
	alreadyBuilt:
		'The image was built before the interruption, so it is not built again',
	built: (image: string) => `Built ${image}`,
	reused: (image: string) =>
		`Build skipped: reusing ${image}, which an earlier deployment built from the same source, build settings, variables and secrets. Redeploy or turn on Clean cache to build again`,
	reuseUnavailable: (image: string, reason: string) =>
		`The earlier image ${image} built from the same inputs can no longer be read: ${reason} Building a new image`,
} as const;
