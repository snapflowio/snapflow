/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { positiveIntegerText } from '../utils/environment-schemas.util';
import {
	defineEnvironment,
	environmentVariable,
} from '../utils/environment-variable.util';

export const egressEnvironment = defineEnvironment(
	{
		title: 'Egress tiers',
		description:
			'Outbound bandwidth and monthly volume per organization trust tier, applied to every workload through the traffic policy',
	},
	{
		EGRESS_NEW_MBPS: environmentVariable(positiveIntegerText().prefault('25'), {
			description:
				'Outbound rate in Mbit/s of each workload of an organization on the new tier.',
		}),
		EGRESS_NEW_MONTHLY_GIB: environmentVariable(
			positiveIntegerText().prefault('100'),
			{
				description:
					'Outbound GiB per calendar month an organization on the new tier sends before it is clamped to EGRESS_OVER_QUOTA_MBPS.',
			}
		),
		EGRESS_NEW_MIN_AGE_DAYS: environmentVariable(
			positiveIntegerText().prefault('7'),
			{
				description:
					'Days an organization must exist before it can leave the new tier.',
			}
		),
		EGRESS_NEW_MIN_CHARGED_USD: environmentVariable(
			positiveIntegerText().prefault('20'),
			{
				description:
					'USD an organization must have been charged, with no open abuse case, before it can leave the new tier.',
			}
		),
		EGRESS_TRUSTED_MBPS: environmentVariable(
			positiveIntegerText().prefault('200'),
			{
				description:
					'Outbound rate in Mbit/s of each workload of an organization on the trusted tier.',
			}
		),
		EGRESS_TRUSTED_MONTHLY_GIB: environmentVariable(
			positiveIntegerText().prefault('2048'),
			{
				description:
					'Outbound GiB per calendar month an organization on the trusted tier sends before it is clamped to EGRESS_OVER_QUOTA_MBPS.',
			}
		),
		EGRESS_OVER_QUOTA_MBPS: environmentVariable(
			positiveIntegerText().prefault('5'),
			{
				description:
					'Outbound rate in Mbit/s of each workload of an organization past its monthly volume, until the month ends or the tier rises.',
			}
		),
	}
);
