/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BillingRestrictedException } from '../../billing/exceptions/billing-restricted.exception';
import { GpuExportRestrictedException } from '../exceptions/gpu-export-restricted.exception';
import { PriceAboveMaximumException } from '../exceptions/price-above-maximum.exception';

export type PlacementRefusal =
	| BillingRestrictedException
	| GpuExportRestrictedException
	| PriceAboveMaximumException;

export function isPlacementRefusal(error: unknown): error is PlacementRefusal {
	return (
		error instanceof BillingRestrictedException ||
		error instanceof GpuExportRestrictedException ||
		error instanceof PriceAboveMaximumException
	);
}
