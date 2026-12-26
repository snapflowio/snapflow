/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { addSeconds } from '../../common/utils/time.util';
import { RealtimeOutboxEvent } from '../entities/realtime-outbox-event.entity';
import type { RealtimeOutboxPayload } from '../types/realtime-outbox.types';
import { claimNoticeKey } from './notice-deduplication.util';

export async function enqueueRealtimeOutboxEvent(
	manager: EntityManager,
	payload: RealtimeOutboxPayload,
	deduplicationKey: string,
	delaySeconds = 0
): Promise<void> {
	await manager.transactional(async (transaction) => {
		if (!(await claimNoticeKey(transaction, deduplicationKey))) return;
		const event = new RealtimeOutboxEvent(payload);
		await transaction
			.createQueryBuilder(RealtimeOutboxEvent)
			.insert({
				...event,
				deduplicationKey,
				availableAt: addSeconds(event.availableAt, delaySeconds),
			})
			.onConflict(['deduplicationKey'])
			.ignore()
			.execute('run');
	});
}
