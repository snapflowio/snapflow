/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MILLISECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
import { JobErrorCode } from '../../machine-job/enums/job-error-code.enum';

export const VOLUME_FILESYSTEM = 'ext4';

export const VOLUME_LIMITS = {
	MAXIMUM_PER_ORGANIZATION: 100,
	MINIMUM_SIZE_GIB: 1,
	MAXIMUM_CREATED_SIZE_GIB: 2_048,
	MAXIMUM_SIZE_GIB: 16_384,
	EXAMPLE_SIZE_GIB: 10,
} as const;

export const VOLUME_RESTORE_CAPACITY_RETRY = {
	ERROR_CODES: new Set<JobErrorCode>([
		JobErrorCode.INSUFFICIENT_CAPACITY,
		JobErrorCode.MACHINE_BUSY,
	]),
	DELAY_MILLISECONDS: MILLISECONDS_PER_MINUTE,
} as const;
