/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { UnprocessableEntityException } from '@nestjs/common';
import { formatStatementMonth } from '../../../billing/utils/reporting/billing-statement.util';
import { apiError } from '../../../common/utils/error/api-error.util';
import { millisecondsBetween } from '../../../common/utils/time.util';
import { MACHINE_HOST_REPORT_LIMITS } from '../../constants/machine-host-report.constants';
import type {
	MachineDiagnosticsDto,
	MachineTrafficReportDto,
} from '../../dto/machine-host-report.dto';
import { MachineApiErrorCode } from '../../enums/machine-api-error-code.enum';
import { MachineDiagnosticStatus } from '../../enums/machine-diagnostic-status.enum';

function rejectReport(message: string): never {
	throw new UnprocessableEntityException(
		apiError(MachineApiErrorCode.REPORT_INVALID, message)
	);
}

function assertNotFuture(observedAt: Date, now: Date, field: string): void {
	if (
		millisecondsBetween(now, observedAt) >
		MACHINE_HOST_REPORT_LIMITS.maximumClockSkewMilliseconds
	) {
		rejectReport(
			`${field} is in the future. Sync the machine clock and report again.`
		);
	}
}

export function assertTrafficReportPlausible(
	report: MachineTrafficReportDto,
	now: Date
): void {
	const observedAt = new Date(report.observedAt);
	assertNotFuture(observedAt, now, 'observedAt');
	if (formatStatementMonth(observedAt) !== report.month) {
		rejectReport(
			`The traffic count for ${report.month} was read outside that month. Report the month the counters were read in.`
		);
	}
}

export function assertDiagnosticsPlausible(
	diagnostics: MachineDiagnosticsDto,
	now: Date
): void {
	assertNotFuture(new Date(diagnostics.checkedAt), now, 'checkedAt');
	const ready =
		diagnostics.checks.length > 0 &&
		diagnostics.checks.every(
			({ required, status }) =>
				!required || status === MachineDiagnosticStatus.PASSED
		);
	if (diagnostics.ready !== ready) {
		rejectReport(
			'ready must be true exactly when the report has checks and every required check passed. Report the checks as snapflow doctor ran them.'
		);
	}
}
