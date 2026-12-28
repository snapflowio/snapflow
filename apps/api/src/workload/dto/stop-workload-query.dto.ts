/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	queryBoolean,
	queryInteger,
} from '@snapflow/schemas/common/fields/query.field';
import { MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS } from '@snapflow/schemas/workload/constants/workload.constants';
import * as z from 'zod';

export const stopWorkloadQuerySchema = z.strictObject({
	force: queryBoolean().meta({
		description:
			'Skip the workload stop hooks and grace period: kill the workload and stop the sandbox at once',
	}),
	gracePeriodSeconds: queryInteger()
		.min(0)
		.max(MAXIMUM_WORKLOAD_STOP_GRACE_SECONDS)
		.optional()
		.meta({
			description:
				'Seconds the workload gets to exit after its stop signal before it is killed, for this stop only; defaults to the workload stop grace of the sandbox',
		}),
});

export type WorkloadStopRequest = z.output<typeof stopWorkloadQuerySchema>;
