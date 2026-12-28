/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MicroUsd } from '../../common/values/micro-usd.value';
import type { Configuration } from '../../config/configuration.config';
import type { EgressTier } from '../enums/egress-tier.enum';

export type EgressPolicy = Configuration['egress'];

export interface EgressStanding {
	readonly organizationId: string;
	readonly createdAt: Date;
	readonly override: EgressTier | null;
	readonly overrideSetAt: Date | null;
	readonly chargedMicroUsd: MicroUsd;
	readonly openAbuseCase: boolean;
	readonly monthEgressBytes: bigint;
}

export interface EgressTierLimits {
	readonly tier: EgressTier;
	readonly bandwidthMbps: number | null;
	readonly monthlyGib: number | null;
}

export interface EgressTierState {
	readonly standing: EgressStanding;
	readonly tier: EgressTier;
	readonly automaticTier: EgressTier;
	readonly limits: EgressTierLimits;
	readonly overQuota: boolean;
	readonly bandwidthMbps: number | null;
	readonly bandwidthBps: number | null;
	readonly monthStartedAt: Date;
	readonly trustedEligibleAt: Date;
}
