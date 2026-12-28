/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import { FundingNoticeKind } from '../../../billing/constants/funding.constants';
import { FundingNoticeEvent } from '../../../billing/events/funding-notice.event';
import { databaseNow } from '../../../infra/database/utils/database-time.util';
import { NOTICE_COOLDOWN_SECONDS } from '../../../notification/constants/notice.constants';
import {
	cooldownNoticeKey,
	enqueueFundingNotice,
} from '../../../notification/utils/notice-outbox.util';
import { workloadDisplayName } from '../../../usage/queries/usage-attribution.query';
import { Workload } from '../../entities/workload.entity';

export async function enqueuePaymentHoldNotice(
	manager: EntityManager,
	held: Workload
): Promise<void> {
	const { paymentHoldLimit } = await manager.findOneOrFail(
		Workload,
		{ id: held.id },
		{ fields: ['paymentHoldLimit'], refresh: true }
	);
	const observedAt = await databaseNow(manager);
	const kind = FundingNoticeKind.SANDBOX_PAUSED_FOR_PAYMENT;
	await enqueueFundingNotice(
		manager,
		new FundingNoticeEvent(
			held.organizationId,
			cooldownNoticeKey(
				observedAt,
				NOTICE_COOLDOWN_SECONDS.paymentHold,
				kind,
				held.id,
				...(paymentHoldLimit ? [paymentHoldLimit] : [])
			),
			{
				kind,
				sandboxId: held.id,
				sandboxName: await workloadDisplayName(manager, held),
				reason: paymentHoldLimit,
			},
			observedAt
		)
	);
}
