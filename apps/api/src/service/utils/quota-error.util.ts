/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { WorkloadErrorCode } from '../../workload/enums/workload-error-code.enum';
import { WorkloadLimitExceededException } from '../../workload/exceptions/workload-limit-exceeded.exception';

export function isQuotaError(error: unknown): boolean {
	return (
		error instanceof WorkloadLimitExceededException &&
		error.code === WorkloadErrorCode.QUOTA_EXCEEDED
	);
}
