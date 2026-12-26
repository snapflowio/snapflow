/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PriceTerms } from '../../marketplace/types/pricing.types';

export interface BillingLinePricing {
	placementPriceId: string | null;
	priceCardId: string;
	terms: PriceTerms;
}

type ComputeConsumedQuantities = {
	durationMillis: string;
	cpu: string;
	memoryGiB: string;
	diskGiB: string;
	gpu: string;
};

type VolumeConsumedQuantities = {
	durationMillis: string;
	diskGiB: string;
};

export type BillingLineConsumedQuantities =
	| ComputeConsumedQuantities
	| VolumeConsumedQuantities;
