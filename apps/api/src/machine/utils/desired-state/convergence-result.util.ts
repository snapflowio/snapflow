/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { JobExecutionResultDto } from '../../../machine-job/dto/job-execution-result.dto';
import { JobErrorCode } from '../../../machine-job/enums/job-error-code.enum';
import {
	JOB_EXECUTION_OUTCOME,
	JOB_EXECUTION_RESULT_SCHEMA_VERSION,
} from '../../constants/machine-reliability.constants';
import type { ConvergenceResult } from '../../dto/contract/sandbox-observed-status.dto';

function errorCode(
	result: ConvergenceResult,
	succeeded: boolean
): JobErrorCode {
	if (result.errorCode !== JobErrorCode.UNSPECIFIED) return result.errorCode;
	return succeeded ? JobErrorCode.NONE : JobErrorCode.UNKNOWN;
}

export function convergenceExecutionResult(
	result: ConvergenceResult,
	succeeded: boolean
): JobExecutionResultDto {
	return {
		...result,
		schemaVersion: JOB_EXECUTION_RESULT_SCHEMA_VERSION,
		outcome: succeeded
			? JOB_EXECUTION_OUTCOME.SUCCEEDED
			: JOB_EXECUTION_OUTCOME.FAILED,
		errorCode: errorCode(result, succeeded),
	};
}
