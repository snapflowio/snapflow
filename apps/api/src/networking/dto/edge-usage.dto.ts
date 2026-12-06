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
import { MINIMUM_POSITIVE_INTEGER } from '../../common/constants/integer.constants';
import { int32 } from '../../common/dto/fields/number.field';
import { sha256Hex } from '../../usage/schemas/machine-usage-envelope.schema';
import {
	EDGE_CONTROL_LIMITS,
	EDGE_SIGNATURE_PATTERN,
	EDGE_USAGE_COUNTER_PATTERN,
	EDGE_USAGE_SEQUENCE_PATTERN,
} from '../constants/edge.constants';
import type { EdgeUsageCheckpoint } from '../entities/edge-usage-checkpoint.entity';
import { networkProtocolSchema } from '../enums/network-protocol.enum';

const counter = z.string().regex(EDGE_USAGE_COUNTER_PATTERN);

const edgeUsageSampleSchema = contract(
	'EdgeUsageSampleDto',
	z.strictObject({
		backendId: z.uuid(),
		assignmentGeneration: int32.min(MINIMUM_POSITIVE_INTEGER),
		protocol: networkProtocolSchema,
		bytesIn: counter,
		bytesOut: counter,
		packetsIn: counter,
		packetsOut: counter,
		tcpConnections: int32.nonnegative().meta({
			description:
				'Connections accepted on a TCP route, or requests proxied on an HTTP route. For HTTP it bounds the per-request header bytes tolerated when Edge and machine byte counts are reconciled.',
		}),
		udpFlows: int32.nonnegative().meta({
			description:
				'UDP flows opened on a UDP route. Retained in the signed checkpoint evidence; it is not a billing dimension.',
		}),
	})
);

export const edgeUsageCheckpointSchema = contract(
	'EdgeUsageCheckpointDto',
	z.strictObject({
		usageEpoch: int32.min(MINIMUM_POSITIVE_INTEGER).meta({
			description:
				'Usage epoch opened by the Edge through POST /edge/usage-epochs; the sequence restarts at 1 in each epoch',
		}),
		sequence: z.string().regex(EDGE_USAGE_SEQUENCE_PATTERN).meta({
			description: 'Monotonic decimal uint64 sequence within the usage epoch',
		}),
		previousDigest: sha256Hex.optional(),
		digest: sha256Hex,
		edgeSessionGeneration: int32.min(MINIMUM_POSITIVE_INTEGER),
		intervalStartedAt: offsetDateTime,
		intervalEndedAt: offsetDateTime,
		samples: z
			.array(edgeUsageSampleSchema)
			.nonempty()
			.max(EDGE_CONTROL_LIMITS.maximumUsageSamplesPerCheckpoint),
		signature: z
			.string()
			.regex(EDGE_SIGNATURE_PATTERN)
			.meta({ description: 'Unpadded base64url Ed25519 signature' }),
	})
);

export type EdgeUsageCheckpointDto = z.output<typeof edgeUsageCheckpointSchema>;

export const edgeUsageCheckpointAcknowledgementSchema = contract(
	'EdgeUsageCheckpointAcknowledgementDto',
	z.object({ usageEpoch: int32, sequence: z.string(), digest: sha256Hex })
);

export type EdgeUsageCheckpointAcknowledgementDto = z.input<
	typeof edgeUsageCheckpointAcknowledgementSchema
>;

export function toEdgeUsageCheckpointAcknowledgementDto(
	checkpoint: Pick<EdgeUsageCheckpoint, 'usageEpoch' | 'sequence' | 'digest'>
): EdgeUsageCheckpointAcknowledgementDto {
	return {
		usageEpoch: checkpoint.usageEpoch,
		sequence: checkpoint.sequence,
		digest: checkpoint.digest,
	};
}

export const edgeUsageEpochSchema = contract(
	'EdgeUsageEpochDto',
	z.object({
		usageEpoch: int32.min(MINIMUM_POSITIVE_INTEGER).meta({
			description:
				'Newly opened usage epoch; every earlier epoch of this Edge is closed',
		}),
		previousDigest: sha256Hex.optional().meta({
			description:
				'Digest of the last accepted checkpoint of this Edge; the first checkpoint of the epoch chains to it',
		}),
	})
);

export type EdgeUsageEpochDto = z.input<typeof edgeUsageEpochSchema>;
