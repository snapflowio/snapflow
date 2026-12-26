/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { int64, positiveInteger } from '../../common/dto/fields/number.field';
import {
	BYTE_COUNT_PATTERN,
	MACHINE_DIAGNOSTIC_CHECK_NAME_PATTERN,
	MACHINE_REPORT_LIMITS,
	TRAFFIC_MONTH_PATTERN,
} from '../constants/machine-report.constants';
import { machineDiagnosticStatusSchema } from '../enums/machine-diagnostic-status.enum';
import { machinePaymentHoldReasonSchema } from '../enums/machine-payment-hold-reason.enum';

const reportText = z.string().max(MACHINE_REPORT_LIMITS.maximumTextLength);
const benchmarkField = z
	.string()
	.max(MACHINE_REPORT_LIMITS.maximumBenchmarkFieldLength);
const counter = int64.nonnegative();

const machineDiagnosticCheckSchema = contract(
	'MachineDiagnosticCheck',
	z.strictObject({
		name: z
			.string()
			.max(MACHINE_REPORT_LIMITS.maximumCheckNameLength)
			.regex(MACHINE_DIAGNOSTIC_CHECK_NAME_PATTERN)
			.meta({
				description: 'Check name, as `snapflow doctor --json` reports it',
			}),
		status: machineDiagnosticStatusSchema,
		required: z.boolean().meta({
			description: 'Whether the machine cannot serve sandboxes until it passes',
		}),
		detail: reportText,
		remediation: reportText.optional().meta({
			description: 'What the host should do when the check did not pass',
		}),
	})
);

export const machineDiagnosticsSchema = contract(
	'MachineDiagnostics',
	z.strictObject({
		ready: z
			.boolean()
			.meta({ description: 'True when every required check passed' }),
		checks: z
			.array(machineDiagnosticCheckSchema)
			.max(MACHINE_REPORT_LIMITS.maximumChecks),
		checkedAt: offsetDateTime.meta({
			description: 'When the machine ran the checks',
		}),
	})
);

export type MachineDiagnosticsDto = z.output<typeof machineDiagnosticsSchema>;

const machinePaymentHoldSchema = contract(
	'MachinePaymentHold',
	z.strictObject({
		workloadId: z.uuid(),
		reason: machinePaymentHoldReasonSchema,
		detail: reportText.meta({
			description: 'The amounts or window behind the reason',
		}),
		heldAt: offsetDateTime.meta({ description: 'When the machine held it' }),
	})
);

export const machinePaymentHoldsSchema = contract(
	'MachinePaymentHolds',
	z.strictObject({
		holds: z
			.array(machinePaymentHoldSchema)
			.max(MACHINE_REPORT_LIMITS.maximumHolds)
			.meta({
				description: 'Workloads the machine paused until their customers pay',
			}),
		observedAt: offsetDateTime.meta({
			description: 'When the machine read its holds',
		}),
	})
);

export type MachinePaymentHoldsDto = z.output<typeof machinePaymentHoldsSchema>;

const machineMeasurementDistributionSchema = contract(
	'MachineMeasurementDistribution',
	z.strictObject({ p50: counter, p95: counter, p99: counter })
);

function distribution(description: string) {
	return machineMeasurementDistributionSchema.meta({ description });
}

export const machineLocalBenchmarkSchema = contract(
	'MachineLocalBenchmark',
	z.strictObject({
		schema: benchmarkField,
		recordedAt: offsetDateTime,
		architecture: benchmarkField,
		kernel: benchmarkField,
		logicalCpus: positiveInteger,
		samples: positiveInteger.max(MACHINE_REPORT_LIMITS.maximumBenchmarkSamples),
		releaseVersion: benchmarkField,
		releaseBundleDigest: benchmarkField,
		releaseAssetBytes: counter,
		cacheState: benchmarkField,
		releaseVerificationNanos: distribution(
			'Time to verify the installed release'
		),
		storageWriteBytesPerSecond: distribution('Storage write throughput'),
		storageReadBytesPerSecond: distribution('Storage read throughput'),
		apiHealthLatencyNanos: distribution('Latency of the API health endpoint'),
	})
);

export type MachineLocalBenchmarkDto = z.output<
	typeof machineLocalBenchmarkSchema
>;

export const machineTrafficReportSchema = contract(
	'MachineTrafficReport',
	z.strictObject({
		month: z.string().regex(TRAFFIC_MONTH_PATTERN).meta({
			description: 'The UTC month the count covers, as YYYY-MM',
			example: '2026-11',
		}),
		bytes: z.string().regex(BYTE_COUNT_PATTERN).meta({
			description:
				'Bytes every sandbox on the machine sent and received this month, as a decimal string',
		}),
		observedAt: offsetDateTime.meta({
			description: 'When the machine read its counters',
		}),
	})
);

export type MachineTrafficReportDto = z.output<
	typeof machineTrafficReportSchema
>;
