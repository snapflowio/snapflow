/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { JobErrorCode } from '../enums/job-error-code.enum';

export const CAPACITY_RETRY_ERROR_CODES: ReadonlySet<JobErrorCode> = new Set([
	JobErrorCode.INSUFFICIENT_CAPACITY,
	JobErrorCode.MACHINE_BUSY,
]);

export const PLACEMENT_RETRY_ERROR_CODES: ReadonlySet<JobErrorCode> = new Set([
	...CAPACITY_RETRY_ERROR_CODES,
	JobErrorCode.HOST_IO_FAILED,
	JobErrorCode.DEADLINE_EXCEEDED,
]);
