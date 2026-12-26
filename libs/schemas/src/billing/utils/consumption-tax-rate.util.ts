/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

import { CONSUMPTION_TAX_RATES } from '../constants/consumption-tax.constants';

const ISO_DATE_LENGTH = 10;

export function consumptionTaxRateBasisPoints(
	country: string,
	at: Date
): number | null {
	const day = at.toISOString().slice(0, ISO_DATE_LENGTH);
	const inForce = CONSUMPTION_TAX_RATES.filter(
		(rate) => rate.country === country && rate.effectiveFrom <= day
	).sort((left, right) =>
		right.effectiveFrom.localeCompare(left.effectiveFrom)
	);
	return inForce[0]?.rateBasisPoints ?? null;
}
