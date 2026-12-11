/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	DAYS_PER_WEEK,
	SECONDS_PER_HOUR,
	SECONDS_PER_MINUTE,
} from '@snapflow/schemas/common/constants/time.constants';
import {
	TEMPLATE_LIMITS,
	TEMPLATE_VERSION_HASH_LENGTH,
} from '@snapflow/schemas/template/constants/template.constants';
import { IMAGE_REFERENCE_LIMITS } from '../../common/constants/image-reference.constants';
import { DEPLOYMENT_ADDRESS } from '../../networking/constants/public-port.constants';

export const TEMPLATE_SNAPSHOT_NAMESPACE = 'templates';

export const TEMPLATE_PREWARM_TOP_N = 3;

export const TEMPLATE_PREWARM = {
	deployWindowDays: DAYS_PER_WEEK,
	minimumFreeDiskFraction: 0.25,
} as const;

export const TEMPLATE_COLUMN_LENGTHS = {
	templateId: TEMPLATE_LIMITS.idLength,
	versionKey:
		TEMPLATE_LIMITS.appVersionLength + 1 + TEMPLATE_VERSION_HASH_LENGTH,
	imageReference: IMAGE_REFERENCE_LIMITS.maximumNameLength,
	snapshotName: IMAGE_REFERENCE_LIMITS.maximumNameLength,
	verificationRunId: 128,
	deploymentName: TEMPLATE_LIMITS.deploymentNameLength,
	slug: DEPLOYMENT_ADDRESS.maximumLabelLength,
	identifier: TEMPLATE_LIMITS.identifierLength,
	revision: TEMPLATE_LIMITS.licenceRevisionLength,
	licenceUrl: 2_048,
	errorCode: 64,
	errorReason: 1_024,
	requestIp: 45,
	principalId: 255,
} as const;

export const TEMPLATE_DEPLOYMENT_SLUG_PATTERN = DEPLOYMENT_ADDRESS.labelPattern;

export const TEMPLATE_ICON = {
	contentType: 'image/svg+xml',
	contentSecurityPolicy:
		"default-src 'none'; img-src data:; style-src 'unsafe-inline'; sandbox",
	cacheControl: `public, max-age=${SECONDS_PER_HOUR}`,
	fileName: 'icon.svg',
} as const;

export const TEMPLATE_SNAPSHOT_RETENTION = {
	lockKey: 'template-snapshot-retention-lock',
	lockTtlSeconds: 5 * SECONDS_PER_MINUTE,
} as const;

export const TEMPLATE_GPU_COUNT = 1;

export const TEMPLATE_VERIFICATION_RUN_ID_PATTERN =
	/^[A-Za-z0-9][A-Za-z0-9._:/-]*$/;
