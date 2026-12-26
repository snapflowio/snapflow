/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Inject,
	Injectable,
	type OnApplicationBootstrap,
	type OnModuleDestroy,
} from '@nestjs/common';
import type { ObservableCallback } from '@opentelemetry/api';
import { snapflowEscrowAbi } from '@snapflow/contracts/escrow';
import { type PublicClient, zeroAddress } from 'viem';
import { maxBigInt } from '../../../common/utils/fixed-point.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import {
	METRIC_NAME,
	METRIC_UNIT,
} from '../../../infra/metrics/constants/metrics.constants';
import { lazyInstrument } from '../../../infra/metrics/utils/snapflow-meter.util';
import { SETTLEMENT_PUBLIC_CLIENT } from '../../constants/settlement.constants';
import { SettlementTermsService } from '../chain/settlement-terms.service';

const globalClaimLimitUsed = lazyInstrument((meter) =>
	meter.createObservableGauge(
		METRIC_NAME.SETTLEMENT_CLAIM_LIMIT_GLOBAL_USED_RATIO,
		{
			description:
				"Share of the escrow's global hourly claim limit used in the current claim hour, from 0 to 1",
			unit: METRIC_UNIT.RATIO,
		}
	)
);

@Injectable()
export class ClaimLimitMetricsService
	implements OnApplicationBootstrap, OnModuleDestroy
{
	constructor(
		private readonly terms: SettlementTermsService,
		private readonly config: TypedConfigService,
		@Inject(SETTLEMENT_PUBLIC_CLIENT) private readonly client: PublicClient
	) {}

	private readonly observe: ObservableCallback = async (result) => {
		const [{ claimLimits }, [globalRoom]] = await Promise.all([
			this.terms.governed(),
			this.client.readContract({
				address: this.config.get('settlement.escrowAddress'),
				abi: snapflowEscrowAbi,
				functionName: 'claimRoomOf',
				args: [zeroAddress],
			}),
		]);
		const used = maxBigInt(0n, claimLimits.globalHourly - globalRoom);
		result.observe(Number(used) / Number(claimLimits.globalHourly));
	};

	onApplicationBootstrap(): void {
		globalClaimLimitUsed().addCallback(this.observe);
	}

	onModuleDestroy(): void {
		globalClaimLimitUsed().removeCallback(this.observe);
	}
}
