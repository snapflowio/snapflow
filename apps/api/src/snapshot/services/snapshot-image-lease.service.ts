/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Injectable } from '@nestjs/common';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { SNAPSHOT_IMAGE_LOCK } from '../constants/snapshot.constants';

@Injectable()
export class SnapshotImageLeaseService {
	constructor(private readonly locks: RedisLockProvider) {}

	async holding<Result>(
		ref: string,
		work: () => Promise<Result>
	): Promise<Result> {
		const lease = await this.locks.acquire(
			`${SNAPSHOT_IMAGE_LOCK.KEY_PREFIX}${ref}`,
			SNAPSHOT_IMAGE_LOCK.TTL_SECONDS,
			SNAPSHOT_IMAGE_LOCK.WAIT_MILLISECONDS
		);
		return this.locks.holding(lease, work);
	}
}
