/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { RealtimeOutboxDeduplication } from '../entities/realtime-outbox-deduplication.entity';

export async function claimNoticeKey(
	manager: EntityManager,
	deduplicationKey: string
): Promise<boolean> {
	const claimed = await manager
		.createQueryBuilder(RealtimeOutboxDeduplication)
		.insert({ deduplicationKey })
		.onConflict(['deduplicationKey'])
		.ignore()
		.execute('run');
	return claimed.affectedRows > 0;
}

export async function releaseNoticeKey(
	manager: EntityManager,
	deduplicationKey: string
): Promise<void> {
	await manager.nativeDelete(RealtimeOutboxDeduplication, { deduplicationKey });
}
