/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_DAY } from '@snapflow/schemas/common/constants/time.constants';

export const WORKLOAD_COMMAND = {
	MAXIMUM_ARGUMENTS: 256,
	MAXIMUM_ARGUMENT_LENGTH: 128 * 1_024 - 1,
	MAXIMUM_SECONDS: SECONDS_PER_DAY,
} as const;
