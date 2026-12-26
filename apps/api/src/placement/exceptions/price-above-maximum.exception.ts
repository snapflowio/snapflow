/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ConflictException } from '@nestjs/common';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import { WorkloadPlacementErrorCode } from '../../workload/enums/workload-placement-error-code.enum';

const PRICE_ABOVE_MAXIMUM_MESSAGE =
	"The machine's price is above the maximum price. Raise the maximum, or move to another machine.";

export class PriceAboveMaximumException extends ConflictException {
	constructor(hourlyPrice: MicroUsd, maximum: MicroUsd) {
		super({
			code: WorkloadPlacementErrorCode.PRICE_ABOVE_MAXIMUM,
			message: PRICE_ABOVE_MAXIMUM_MESSAGE,
			hourlyPriceMicroUsd: hourlyPrice.toString(),
			maxHourlyPriceMicroUsd: maximum.toString(),
		});
	}
}
