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
import { cursorPage } from '../../common/dto/cursor-page.dto';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../common/dto/fields/number.field';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import {
	sha256Hex,
	unsignedIntegerString,
} from '../../usage/schemas/machine-usage-envelope.schema';
import { machineUsageRuntimeStateSchema } from '../enums/machine-usage-runtime-state.enum';

const machineUsageHeadSchema = contract(
	'MachineUsageHead',
	z.object({
		generationId: z.uuid(),
		payloadDigest: sha256Hex,
	})
);

export type MachineUsageHeadDto = z.input<typeof machineUsageHeadSchema>;

const machineReportablePlacementSchema = contract(
	'MachineReportablePlacement',
	z.object({
		placementId: z.uuid(),
		workloadId: z.uuid(),
		assignmentGeneration: z.int(),
		fencingToken: z.uuid(),
		placedAt: z.iso.datetime(),
		releasedAt: nullableTimestamp.optional(),
		usageHeads: z.array(machineUsageHeadSchema).meta({
			description:
				'The last usage receipt accepted for each runtime generation of this placement; the next receipt of a generation carries its payload digest as previousDigest',
		}),
	})
);

export type MachineReportablePlacementDto = z.input<
	typeof machineReportablePlacementSchema
>;

export const machineReportablePlacementPageSchema = cursorPage(
	'MachineReportablePlacementPage',
	machineReportablePlacementSchema
);

export type MachineReportablePlacementPageDto = z.input<
	typeof machineReportablePlacementPageSchema
>;

function counter(description: string) {
	return unsignedIntegerString.meta({ description });
}

export const machineUsageReceiptSchema = contract(
	'MachineUsageReceipt',
	z.strictObject({
		placementId: z.uuid(),
		workloadId: z.uuid(),
		assignmentGeneration: positiveInteger,
		fencingToken: z.uuid(),
		generationId: z.uuid(),
		sequence: counter('Monotonic unsigned sequence in the runtime generation'),
		previousDigest: sha256Hex.meta({
			description:
				'Payload digest of the previous reading in the placement runtime generation, or 64 zeros for its first reading',
		}),
		sampledAt: offsetDateTime,
		state: machineUsageRuntimeStateSchema,
		runningMillis: counter(
			'Cumulative milliseconds the runtime spent started in its generation'
		),
		internetEgressBytes: counter(
			'Cumulative bytes the guest sent to the internet in the runtime generation (billable egress candidate)'
		),
		internetIngressBytes: counter(
			'Cumulative bytes the guest received on connections it opened to the internet in the runtime generation'
		),
		hostEgressBytes: counter(
			'Cumulative bytes the guest sent to the host, which relays Edge exposure responses'
		),
		hostIngressBytes: counter(
			'Cumulative bytes the host sent to the guest, which relays Edge exposure requests'
		),
		tapEgressBytes: counter(
			'Cumulative frame bytes the guest transmitted on its TAP device'
		),
		tapIngressBytes: counter(
			'Cumulative frame bytes the guest received on its TAP device'
		),
		cpu: nonnegativeInteger,
		memoryGiB: nonnegativeInteger,
		diskGiB: nonnegativeInteger,
		gpu: nonnegativeInteger,
		signature: z.string().nonempty().meta({
			description: 'Ed25519 signature encoded as unpadded base64url',
		}),
	})
);

export type MachineUsageReceiptDto = z.output<typeof machineUsageReceiptSchema>;

export const acceptedMachineUsageReceiptSchema = contract(
	'AcceptedMachineUsageReceipt',
	z.object({
		id: z.uuid(),
		payloadDigest: z.string(),
		acceptedComputeDeltaMillis: z.string(),
		acceptedStorageDeltaMillis: z.string(),
		acceptedInternetEgressDeltaBytes: z.string().meta({
			description:
				'Internet egress bytes accepted for billing after the physical link clamp',
		}),
		acceptedInternetIngressDeltaBytes: z.string().meta({
			description:
				'Internet ingress bytes accepted after the physical link clamp; ingress is never charged',
		}),
	})
);

export type AcceptedMachineUsageReceiptDto = z.input<
	typeof acceptedMachineUsageReceiptSchema
>;
