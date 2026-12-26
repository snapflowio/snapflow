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

export const metricEnvironment = defineEnvironment(
	{
		title: 'Metrics',
		description:
			'Per-container workload metric samples shown on monitoring pages',
	},
	{
		METRIC_RETENTION_HOURS: environmentVariable(
			positiveIntegerText().prefault('24'),
			{
				description:
					'Hours workload metric samples are kept before they are deleted.',
			}
		),
	}
);
