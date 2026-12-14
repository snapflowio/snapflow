/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryInteger } from '@snapflow/schemas/common/fields/query.field';
import { decimalString } from '@snapflow/schemas/common/fields/string.field';
import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';
import { HOST_DAILY_EARNINGS_QUERY } from '../constants/host-settlement.constants';

export const hostDailyEarningsQuerySchema = z.strictObject({
	days: queryInteger()
		.min(HOST_DAILY_EARNINGS_QUERY.minimumDays)
		.max(HOST_DAILY_EARNINGS_QUERY.maximumDays)
		.default(HOST_DAILY_EARNINGS_QUERY.defaultDays)
		.meta({ description: 'UTC days to return, ending with today' }),
});

export type HostDailyEarningsQueryDto = z.output<
	typeof hostDailyEarningsQuerySchema
>;

const hostDailyEarningSchema = contract(
	'HostDailyEarning',
	z.object({
		date: z.string().meta({ example: '2026-09-04' }),
		earnedMicroUsd: decimalString,
	})
);

export type HostDailyEarningDto = z.input<typeof hostDailyEarningSchema>;

export const hostDailyEarningsSchema = contract(
	'HostDailyEarnings',
	z.object({
		days: z.array(hostDailyEarningSchema).meta({
			description:
				"The host's share of usage on the organization's machines per UTC day, oldest first, ending with today; days without usage are zero",
		}),
		totalMicroUsd: decimalString.meta({
			description: 'Earned over the returned days, in micro-USD',
		}),
		previousTotalMicroUsd: decimalString.meta({
			description:
				'Earned over the same number of days right before them, in micro-USD',
		}),
		observedAt: z.iso.datetime(),
	})
);

export type HostDailyEarningsDto = z.input<typeof hostDailyEarningsSchema>;
