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
import { ipAddress } from '../../common/dto/fields/ip-address.field';
import { NETWORKING_LIMITS } from '../../networking/constants/networking.constants';
import { ABUSE_REPORT_LIMITS } from '../constants/abuse.constants';
import {
	CONNECTION_RECORDS,
	ICMP_DESTINATION_PORT,
} from '../constants/isp-complaint.constants';
import { ispComplaintProtocolSchema } from '../enums/isp-complaint-protocol.enum';

const machineConnectionFlowSchema = contract(
	'MachineConnectionFlow',
	z.strictObject({
		destinationAddress: ipAddress.meta({
			description: 'Destination outside the machine',
		}),
		destinationPort: z
			.int()
			.min(ICMP_DESTINATION_PORT)
			.max(NETWORKING_LIMITS.maximumPort)
			.meta({ description: 'Destination port; 0 for ICMP' }),
		protocol: ispComplaintProtocolSchema,
		firstSeenAt: offsetDateTime,
		lastSeenAt: offsetDateTime,
	})
);

export type MachineConnectionFlowDto = z.output<
	typeof machineConnectionFlowSchema
>;

const workloadConnectionsShape = {
	flows: z
		.array(machineConnectionFlowSchema)
		.max(CONNECTION_RECORDS.maximumPerReport),
	overflowed: z.boolean().meta({
		description:
			'The workload reached more destinations than the machine records in one report, so some of its flows are missing',
	}),
};

const machineWorkloadConnectionsSchema = contract(
	'MachineWorkloadConnections',
	z.strictObject({ ...workloadConnectionsShape, workloadId: z.uuid() })
);

const machineBuilderConnectionsSchema = contract(
	'MachineBuilderConnections',
	z.strictObject({
		...workloadConnectionsShape,
		builderId: z
			.uuid()
			.meta({ description: 'The image builder VM that opened the flows' }),
		organizationId: z.uuid().meta({
			description: 'The organization whose image builds the builder runs',
		}),
	})
);

export const machineConnectionReportSchema = contract(
	'MachineConnectionReport',
	z.strictObject({
		workloads: z
			.array(machineWorkloadConnectionsSchema)
			.max(ABUSE_REPORT_LIMITS.maximumWorkloads)
			.meta({
				description:
					'Destinations each workload reached since the last report; metadata only, no payload',
			}),
		builders: z
			.array(machineBuilderConnectionsSchema)
			.max(ABUSE_REPORT_LIMITS.maximumWorkloads)
			.meta({
				description:
					'Destinations each image builder reached since the last report; metadata only, no payload',
			}),
		windowStart: z.iso
			.datetime({ offset: true })
			.meta({ description: 'Start of the period this report covers' }),
		windowEnd: z.iso
			.datetime({ offset: true })
			.meta({ description: 'End of the period this report covers' }),
		sentAt: offsetDateTime.meta({
			description:
				'When the machine sent this report by its own clock, so the control plane can reject periods measured by a skewed clock',
		}),
		complete: z.boolean().meta({
			description:
				'The machine sampled every workload throughout the period and this is the last report for it, so the reports for the period hold every flow',
		}),
	})
);

export type MachineConnectionReportDto = z.output<
	typeof machineConnectionReportSchema
>;
