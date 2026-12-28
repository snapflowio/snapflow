/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { CronExpression } from '@nestjs/schedule';

export const DATABASE_PASSWORD_EXIT = {
	APPLIED: 0,
	KEPT: 20,
	UNREACHABLE: 21,
	REJECTED: 22,
} as const;

export const DATABASE_PASSWORD_COMMAND_SECONDS = 30;
export const DATABASE_PASSWORD_WAIT_SECONDS = 60;
export const DATABASE_PASSWORD_ABANDONED_REASON =
	'The password change was abandoned';

export const DATABASE_PASSWORD_SETTLEMENT = {
	JOB: 'settle-database-passwords',
	EXPRESSION: CronExpression.EVERY_30_SECONDS,
	AFTER_SECONDS: 120,
	BATCH_SIZE: 20,
} as const;
