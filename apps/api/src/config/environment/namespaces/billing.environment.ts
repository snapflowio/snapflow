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

export const billingEnvironment = defineEnvironment(
	{
		title: 'Billing',
		description: 'Spending defaults every new organization starts with',
	},
	{
		DEFAULT_ORGANIZATION_MONTHLY_BUDGET_USD: environmentVariable(
			positiveIntegerText().prefault('500'),
			{
				description:
					'Monthly budget in USD a new organization starts with, in block_new mode: once the month reaches it, nothing new starts until the month ends or an organization admin raises or turns off the budget.',
			}
		),
	}
);
