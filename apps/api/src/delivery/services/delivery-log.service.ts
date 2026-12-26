/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode, type ObjectQuery } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import type { CursorPageQuery } from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import type { CursorPage } from '../../common/dto/cursor-page.dto';
import { findCursorPage } from '../../common/utils/pagination/cursor-page.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { DELIVERY_TARGET_COLUMN } from '../constants/delivery.constants';
import { Delivery } from '../entities/delivery.entity';
import { DeliveryAttempt } from '../entities/delivery-attempt.entity';
import { DeliveryMessage } from '../entities/delivery-message.entity';
import { DeliveryAttemptTrigger } from '../enums/delivery-attempt-trigger.enum';
import type { DeliveryKind } from '../enums/delivery-kind.enum';
import { DeliveryStatus } from '../enums/delivery-status.enum';
import type {
	DeliveryRecord,
	DeliveryTargetReference,
} from '../types/delivery.types';

export type DeliveryResend<Kind extends DeliveryKind> =
	| { outcome: 'queued'; record: DeliveryRecord<Kind> }
	| { outcome: 'not_found' }
	| { outcome: 'in_flight' };

@Injectable()
export class DeliveryLogService {
	constructor(private readonly entityManager: EntityManager) {}

	async list<Kind extends DeliveryKind>(
		target: DeliveryTargetReference<Kind>,
		{ limit, cursor }: CursorPageQuery,
		filter: ObjectQuery<Delivery> = {}
	): Promise<CursorPage<DeliveryRecord<Kind>>> {
		const page = await findCursorPage(this.entityManager, Delivery, {
			where: { ...ofTarget(target), ...filter },
			orderBy: { createdAt: 'DESC', id: 'DESC' },
			limit,
			cursor,
		});
		const messages = new Map(
			(
				await this.entityManager.find(DeliveryMessage, {
					id: { $in: page.items.map(({ messageId }) => messageId) },
				})
			).map((message) => [message.id, message])
		);
		return {
			...page,
			items: page.items.flatMap((delivery) => {
				const message = messages.get(delivery.messageId);
				return message?.isOfKind(target.kind)
					? [{ targetId: target.id, delivery, message }]
					: [];
			}),
		};
	}

	async attempts(
		target: DeliveryTargetReference<DeliveryKind>,
		deliveryId: string
	): Promise<DeliveryAttempt[] | null> {
		const known = await this.entityManager.count(Delivery, {
			...ofTarget(target),
			id: deliveryId,
		});
		if (known === 0) return null;
		return this.entityManager.find(
			DeliveryAttempt,
			{ deliveryId },
			{ orderBy: { createdAt: 'DESC', id: 'DESC' } }
		);
	}

	async resend<Kind extends DeliveryKind>(
		target: DeliveryTargetReference<Kind>,
		deliveryId: string
	): Promise<DeliveryResend<Kind>> {
		return this.entityManager.fork().transactional(async (manager) => {
			const delivery = await manager.findOne(
				Delivery,
				{ ...ofTarget(target), id: deliveryId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!delivery) return { outcome: 'not_found' };
			const message = await manager.findOne(DeliveryMessage, {
				id: delivery.messageId,
			});
			if (!message?.isOfKind(target.kind)) return { outcome: 'not_found' };
			const now = await databaseNow(manager);
			if (
				delivery.lockId !== null &&
				delivery.lockedUntil &&
				delivery.lockedUntil > now
			) {
				return { outcome: 'in_flight' };
			}
			manager.assign(delivery, {
				status: DeliveryStatus.PENDING,
				nextTrigger: DeliveryAttemptTrigger.MANUAL,
				nextAttemptAt: now,
				lockedUntil: null,
				updatedAt: now,
			});
			return {
				outcome: 'queued',
				record: { targetId: target.id, delivery, message },
			};
		});
	}
}

function ofTarget({
	kind,
	organizationId,
	id,
}: DeliveryTargetReference<DeliveryKind>): ObjectQuery<Delivery> {
	return { kind, organizationId, [DELIVERY_TARGET_COLUMN[kind]]: id };
}
