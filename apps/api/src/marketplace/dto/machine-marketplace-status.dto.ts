/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { nullableTimestamp } from '../../common/dto/fields/timestamp.field';
import { machineBenchmarkSchema } from '../../verification/dto/machine-verification.dto';
import { listingStateSchema } from '../enums/listing-state.enum';
import { listingVisibilitySchema } from '../enums/listing-visibility.enum';
import { machineTierSchema } from '../enums/machine-tier.enum';

export const machineMarketplaceStatusSchema = contract(
	'MachineMarketplaceStatus',
	z.object({
		tier: machineTierSchema,
		listingState: listingStateSchema,
		visibility: listingVisibilitySchema,
		reasons: z.array(z.string()),
		latestBenchmark: machineBenchmarkSchema.nullable(),
		benchmarkExpiresAt: nullableTimestamp.meta({
			description:
				'When the passed benchmark the machine holds expires; null while it holds none that has not expired',
		}),
	})
);

export type MachineMarketplaceStatusDto = z.input<
	typeof machineMarketplaceStatusSchema
>;
