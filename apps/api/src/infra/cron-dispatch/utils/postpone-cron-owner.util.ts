/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { addSeconds } from '../../../common/utils/time.util';
import { databaseNow } from '../../database/utils/database-time.util';
import { CRON_POSTPONE_SECONDS } from '../constants/cron-dispatch.constants';
import type { CronOwner } from '../types/cron-dispatch.types';

export async function postponeCronOwner(
	manager: EntityManager,
	owner: CronOwner
): Promise<boolean> {
	const retryAt = addSeconds(await databaseNow(manager), CRON_POSTPONE_SECONDS);
	if (owner.nextRunAt && retryAt >= owner.nextRunAt) return false;
	owner.nextRunAt = retryAt;
	await manager.flush();
	return true;
}
