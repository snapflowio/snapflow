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

export const logEnvironment = defineEnvironment(
	{
		title: 'Logs',
		description:
			'Workload, build and deployment log chunks kept in object storage',
	},
	{
		LOG_RETENTION_DAYS: environmentVariable(
			positiveIntegerText().prefault('14'),
			{
				description:
					'Days log chunks are kept before they and their objects are deleted.',
			}
		),
	}
);
