/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { RedisLockProvider } from '../../../infra/redis/providers/redis-lock.provider';
import { CHAIN_PACE } from '../../constants/settlement.constants';

@Injectable()
export class ChainPaceService {
	constructor(private readonly locks: RedisLockProvider) {}

	markActive(): Promise<void> {
		return this.locks.mark(CHAIN_PACE.ACTIVE_KEY, CHAIN_PACE.ACTIVE_SECONDS);
	}

	async due(job: string): Promise<boolean> {
		return (
			(await this.locks.isMarked(CHAIN_PACE.ACTIVE_KEY)) ||
			(await this.locks.claim(
				`${CHAIN_PACE.IDLE_KEY_PREFIX}${job}`,
				CHAIN_PACE.IDLE_INTERVAL_SECONDS
			))
		);
	}
}
