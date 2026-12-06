/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { offsetDateTime } from '@snapflow/schemas/common/fields/date-time.field';
import { httpProtocolUrl } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import {
	nonnegativeInteger,
	positiveInteger,
} from '../../../common/dto/fields/number.field';
import { sha256Hex } from '../../../usage/schemas/machine-usage-envelope.schema';
import { benchmarkProfileSchema } from '../../../verification/enums/benchmark-profile.enum';
import { nonBlankString } from '../fields/machine-contract.field';

export const benchmarkShapeSchema = contract(
	'BenchmarkShape',
	z.object({
		cpu: positiveInteger,
		memoryGib: positiveInteger,
		diskGib: positiveInteger,
		gpu: nonnegativeInteger,
	})
);

export const benchmarkMachinePayloadSchema = contract(
	'BenchmarkMachinePayload',
	z.object({
		benchmarkId: z.uuid(),
		nonce: sha256Hex,
		suiteVersion: positiveInteger,
		profile: benchmarkProfileSchema,
		shape: benchmarkShapeSchema,
		speedtestUrl: httpProtocolUrl.optional().meta({
			description: 'Edge speedtest endpoint; registration benchmarks only',
		}),
		speedtestToken: nonBlankString.optional().meta({
			description: 'Speedtest bearer token; registration benchmarks only',
		}),
		issuedAt: offsetDateTime,
		expiresAt: offsetDateTime,
	})
);

export type BenchmarkMachinePayload = z.input<
	typeof benchmarkMachinePayloadSchema
>;
