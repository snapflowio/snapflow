/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SECONDS_PER_MINUTE } from '@snapflow/schemas/common/constants/time.constants';
export const CRON_DISPATCH_EXPRESSION = '*/5 * * * * *';

export const CRON_DISPATCH_BATCH_SIZE = 100;

export const CRON_POSTPONE_SECONDS = SECONDS_PER_MINUTE;
