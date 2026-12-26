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
import { ABUSE_REPORT_LIMITS } from '../constants/abuse.constants';
import { abuseSignalKindSchema } from '../enums/abuse-signal-kind.enum';
import { abuseSignalSeveritySchema } from '../enums/abuse-signal-severity.enum';

export const machineAbuseFindingSchema = contract(
	'MachineAbuseFinding',
	z.strictObject({
		kind: abuseSignalKindSchema,
		severity: abuseSignalSeveritySchema.meta({
			description:
				'How strong the signal is; a hard signal that does not end stops the workload sooner',
		}),
		count: z.int().min(ABUSE_REPORT_LIMITS.minimumCount).meta({
			description: 'How often the machine saw the signal since its last report',
		}),
		detail: z
			.string()
			.max(ABUSE_REPORT_LIMITS.maximumDetailLength)
			.meta({ description: 'What the machine saw, for the reviewer' }),
	})
);

export type MachineAbuseFindingDto = z.output<typeof machineAbuseFindingSchema>;

const machineWorkloadAbuseSchema = contract(
	'MachineWorkloadAbuse',
	z.strictObject({
		workloadId: z.uuid(),
		findings: z
			.array(machineAbuseFindingSchema)
			.min(ABUSE_REPORT_LIMITS.minimumFindings)
			.max(ABUSE_REPORT_LIMITS.maximumFindings),
	})
);

export const machineAbuseReportSchema = contract(
	'MachineAbuseReport',
	z.strictObject({
		observedAt: offsetDateTime.meta({
			description: 'When the machine evaluated the signals',
		}),
		workloads: z
			.array(machineWorkloadAbuseSchema)
			.max(ABUSE_REPORT_LIMITS.maximumWorkloads),
	})
);

export type MachineAbuseReportDto = z.output<typeof machineAbuseReportSchema>;
