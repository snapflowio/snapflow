/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import {
	MACHINE_DEFAULT_MAINTENANCE_WINDOW,
	MACHINE_MAINTENANCE_WINDOW,
	MACHINE_OFFER_LIMITS,
	MACHINE_UNPOSTED_LIMITS,
} from '@snapflow/schemas/machine/constants/machine-host-settings.constants';
import {
	formatMaintenanceWindow,
	minutesToClock,
} from '@snapflow/schemas/machine/utils/maintenance-window.util';
import * as z from 'zod';
import { MICRO_USD_PER_USD } from '../../common/constants/money.constants';
import { abuseEnforcementModeSchema } from '../../settings/enums/abuse-enforcement-mode.enum';
import {
	MACHINE_UNPOSTED_PATTERN,
	RENT_GPU_ONLY_WHEN_IDLE_DESCRIPTION,
	SANDBOX_BANDWIDTH_LIMIT_MBPS,
	SANDBOX_BURST_MIB,
	SANDBOX_MAX_CONNECTIONS,
	SANDBOX_NEW_CONNECTIONS_PER_SECOND,
	SANDBOX_PACKETS_PER_SECOND,
} from '../constants/machine-host-settings.constants';
import { machineRuntimePolicySchema } from './machine-runtime-policy.dto';

const {
	startMinuteUtc: DEFAULT_START_MINUTE_UTC,
	durationMinutes: DEFAULT_DURATION_MINUTES,
} = MACHINE_DEFAULT_MAINTENANCE_WINDOW;

export const machineMaintenanceWindowSchema = contract(
	'MachineMaintenanceWindow',
	z.strictObject({
		startMinuteUtc: z
			.int()
			.nonnegative()
			.max(MACHINE_MAINTENANCE_WINDOW.MAXIMUM_START_MINUTE_UTC)
			.meta({
				description: `Minute of the UTC day the window opens at; ${DEFAULT_START_MINUTE_UTC} is ${minutesToClock(DEFAULT_START_MINUTE_UTC)} UTC`,
				example: DEFAULT_START_MINUTE_UTC,
			}),
		durationMinutes: z
			.int()
			.min(MACHINE_MAINTENANCE_WINDOW.MINIMUM_DURATION_MINUTES)
			.max(MACHINE_MAINTENANCE_WINDOW.MAXIMUM_DURATION_MINUTES)
			.meta({
				description: 'How long the window stays open; it may run past midnight',
				example: DEFAULT_DURATION_MINUTES,
			}),
	})
);

export type MachineMaintenanceWindowDto = z.output<
	typeof machineMaintenanceWindowSchema
>;

function offer(maximum: number, description: string) {
	return z
		.int()
		.min(MACHINE_OFFER_LIMITS.MINIMUM)
		.max(maximum)
		.nullable()
		.meta({
			description: `${description}; null offers all the machine admits`,
		});
}

const machineOfferSchema = contract(
	'MachineOffer',
	z.strictObject({
		vcpus: offer(MACHINE_OFFER_LIMITS.MAXIMUM_VCPUS, 'Most vCPUs offered'),
		memoryGiB: offer(
			MACHINE_OFFER_LIMITS.MAXIMUM_MEMORY_GIB,
			'Most memory offered, in GiB'
		),
		diskGiB: offer(
			MACHINE_OFFER_LIMITS.MAXIMUM_DISK_GIB,
			'Most disk offered, in GiB'
		),
	})
);

const machineHostSettingsFields = z.strictObject({
	maintenanceWindow: machineMaintenanceWindowSchema.nullable().meta({
		description: `The daily UTC window the platform lets the machine start release updates in; null keeps the default, ${formatMaintenanceWindow(DEFAULT_START_MINUTE_UTC, DEFAULT_DURATION_MINUTES)}`,
	}),
	offer: machineOfferSchema.meta({
		description: 'The capacity the machine offers to sandboxes',
	}),
	rentGpu: z.boolean().meta({
		description:
			'Rent the GPUs of the machine. While it is on, the machine takes GPU work, and other work only from customers who already run something on it',
	}),
	rentGpuOnlyWhenIdle: z.boolean().meta({
		description: RENT_GPU_ONLY_WHEN_IDLE_DESCRIPTION,
	}),
	maxUnpostedMicroUsd: z
		.string()
		.regex(MACHINE_UNPOSTED_PATTERN)
		.nullable()
		.meta({
			description: `Most earnings, in micro-USD, the machine lets accrue unposted before it holds its workloads and refuses new ones; null keeps the default of ${MACHINE_UNPOSTED_LIMITS.DEFAULT / MICRO_USD_PER_USD} USDC`,
			example: MACHINE_UNPOSTED_LIMITS.DEFAULT.toString(),
		}),
});

export const machineHostSettingsSchema = contract(
	'MachineHostSettings',
	machineHostSettingsFields
);

export type MachineHostSettingsDto = z.output<typeof machineHostSettingsSchema>;

function trafficLimit(
	{ MINIMUM, MAXIMUM }: { readonly MINIMUM: number; readonly MAXIMUM: number },
	description: string
) {
	return z.int().min(MINIMUM).max(MAXIMUM).meta({ description });
}

const machineTrafficPolicySchema = contract(
	'MachineTrafficPolicy',
	z.object({
		uploadBandwidthLimitMbps: trafficLimit(
			SANDBOX_BANDWIDTH_LIMIT_MBPS,
			'Upload limit of every sandbox on this machine, Mbps'
		),
		downloadBandwidthLimitMbps: trafficLimit(
			SANDBOX_BANDWIDTH_LIMIT_MBPS,
			'Download limit of every sandbox on this machine, Mbps'
		),
		machineUploadLimitMbps: z
			.int()
			.min(SANDBOX_BANDWIDTH_LIMIT_MBPS.MINIMUM)
			.nullable()
			.meta({
				description:
					'Combined upload limit of all sandboxes on this machine, Mbps, from its measured uplink; null until the uplink is measured',
			}),
		burstMib: trafficLimit(
			SANDBOX_BURST_MIB,
			'Traffic a sandbox may send or receive at full speed before its limits apply, MiB'
		),
		packetsPerSecond: trafficLimit(
			SANDBOX_PACKETS_PER_SECOND,
			'Packets per second a sandbox may send'
		),
		newConnectionsPerSecond: trafficLimit(
			SANDBOX_NEW_CONNECTIONS_PER_SECOND,
			'New outbound connections per second a sandbox may open'
		),
		maxConnections: trafficLimit(
			SANDBOX_MAX_CONNECTIONS,
			'Open connections a sandbox may hold'
		),
		enforcement: abuseEnforcementModeSchema.meta({
			description: 'Observe counts over-limit traffic; enforce drops it',
		}),
		monthlyTrafficCapGb: z.number().nullable().meta({
			description:
				"The host's monthly traffic cap, GB; the machine reports reaching it",
		}),
	})
);

export type MachineTrafficPolicyDto = z.input<
	typeof machineTrafficPolicySchema
>;

export const machineHostSettingsDocumentSchema = contract(
	'MachineHostSettingsDocument',
	machineHostSettingsFields.omit({ maintenanceWindow: true }).extend({
		stoppedGpuCards: z.array(z.string()).meta({
			description:
				'IDs of the GPU cards the host stopped renting; the machine gives them no new work',
		}),
		traffic: machineTrafficPolicySchema,
		publicAddresses: z.array(z.string()).meta({
			description:
				"Public IPv4 addresses the platform sees this machine connect from; sandboxes must not reach them, since they lead back to the host's router and its port forwards",
		}),
		edgeAddresses: z.array(z.string()).meta({
			description:
				'The public addresses above that also belong to an Edge; sandboxes may reach only its web ports there',
		}),
		runtimePolicy: machineRuntimePolicySchema.meta({
			description:
				'What the machine should run its workloads with; the machine restarts its service when this differs from its session',
		}),
		digest: z.string().meta({
			description: 'Lowercase hexadecimal SHA-256 of the document',
		}),
	})
);

export type MachineHostSettingsDocumentDto = z.input<
	typeof machineHostSettingsDocumentSchema
>;
