/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { queryInteger } from '@snapflow/schemas/common/fields/query.field';
import * as z from 'zod';
import { CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS } from '../../infra/control-wake/constants/control-wake.constants';
import { workloadStateSchema } from '../../workload/enums/workload-state.enum';

export const awaitSandboxStateChangeQuerySchema = z.strictObject({
	observedState: workloadStateSchema.meta({
		description: 'The state the caller last observed',
	}),
	waitSeconds: queryInteger()
		.nonnegative()
		.max(CONTROL_LONG_POLL_MAXIMUM_WAIT_SECONDS)
		.meta({
			description:
				'How long to wait for the state to change before returning the unchanged sandbox',
		}),
});

export type AwaitSandboxStateChangeQueryDto = z.output<
	typeof awaitSandboxStateChangeQuerySchema
>;
