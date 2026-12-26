/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { DeliveryKind } from '../../delivery/enums/delivery-kind.enum';
import { publishDeliveries } from '../../delivery/queries/delivery-publish.query';
import { Organization } from '../../organization/entities/organization.entity';
import {
	type NoticeAudience,
	noticeRecipientIds,
} from '../queries/notice-recipients.query';
import type { NoticeEmailPayload } from '../types/notice-email.types';
import { claimNoticeKey } from './notice-deduplication.util';

export interface NoticeDelivery {
	organizationId: string;
	noticeId: string;
	audience: NoticeAudience;
	email: (organizationName: string) => NoticeEmailPayload;
	publishElsewhere?: (
		transaction: EntityManager,
		organizationName: string
	) => Promise<void>;
}

export async function deliverNotice(
	manager: EntityManager,
	{
		organizationId,
		noticeId,
		audience,
		email,
		publishElsewhere,
	}: NoticeDelivery
): Promise<void> {
	await manager.transactional(async (transaction) => {
		if (!(await claimNoticeKey(transaction, noticeId))) return;
		const organization = await transaction.findOne(
			Organization,
			{ id: organizationId },
			{ fields: ['name'], disableIdentityMap: true }
		);
		if (!organization) return;
		const payload = email(organization.name);
		await publishDeliveries(transaction, {
			kind: DeliveryKind.EMAIL,
			organizationId,
			type: payload.category,
			payload,
			deduplicationKey: noticeId,
			targetIds: await noticeRecipientIds(
				transaction,
				organizationId,
				audience
			),
		});
		await publishElsewhere?.(transaction, organization.name);
	});
}
