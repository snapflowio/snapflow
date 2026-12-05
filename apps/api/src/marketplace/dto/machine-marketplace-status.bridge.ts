/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ApiProperty, ApiSchema } from '@nestjs/swagger';
import {
	componentRef,
	NULLABLE_DATE,
} from '../../common/dto/api-property.bridge';
import {
	type MachineBenchmarkDto,
	machineBenchmarkSchema,
} from '../../verification/dto/machine-verification.dto';
import { ListingState } from '../enums/listing-state.enum';
import { ListingVisibility } from '../enums/listing-visibility.enum';
import { MachineTier } from '../enums/machine-tier.enum';
import type { MachineMarketplaceStatusDto } from './machine-marketplace-status.dto';

@ApiSchema({ name: 'MachineMarketplaceStatus' })
export class MachineMarketplaceStatusBridgeDto
	implements MachineMarketplaceStatusDto
{
	@ApiProperty({ enum: MachineTier, enumName: 'MachineTier' })
	tier: MachineTier;

	@ApiProperty({ enum: ListingState, enumName: 'ListingState' })
	listingState: ListingState;

	@ApiProperty({ enum: ListingVisibility, enumName: 'ListingVisibility' })
	visibility: ListingVisibility;

	@ApiProperty({ type: [String] })
	reasons: string[];

	@ApiProperty({ ...componentRef(machineBenchmarkSchema), nullable: true })
	latestBenchmark: MachineBenchmarkDto | null;

	@ApiProperty({
		...NULLABLE_DATE,
		description:
			'When the passed benchmark the machine holds expires; null while it holds none that has not expired',
	})
	benchmarkExpiresAt: string | null;
}
