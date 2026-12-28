/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { ConsumptionTaxDto } from '../dto/billing-profile.dto';

export interface ConsumptionTaxAmount extends ConsumptionTaxDto {
	netMicroUsd: string;
	taxMicroUsd: string;
}

export interface ChargeTaxComposition {
	chargeId: string;
	country: string | null;
	rateBasisPoints: number | null;
	grossMicroUsd: bigint;
}

export interface TaxedRefundLine {
	chargeId: string;
	amountMicroUsd: bigint;
}
