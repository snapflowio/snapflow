/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { OrganizationEvents } from '../../../organization/constants/organization-events.constants';
import { Member } from '../../../organization/entities/member.entity';
import { OrganizationMembershipChangedEvent } from '../../../organization/events/organization-membership-changed.event';
import { PaymentWalletService } from './payment-wallet.service';

@Injectable()
export class MemberWalletRevocationService {
	private readonly logger = new Logger(MemberWalletRevocationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly wallets: PaymentWalletService
	) {}

	@OnEvent(OrganizationEvents.MEMBERSHIP_CHANGED)
	async handleMembershipChanged(
		event: OrganizationMembershipChangedEvent
	): Promise<void> {
		const membership = await this.entityManager
			.fork()
			.findOne(
				Member,
				{ organizationId: event.organizationId, userId: event.userId },
				{ fields: ['id'] }
			);
		if (membership) return;
		const purposes = await this.wallets.unlinkMemberWallets(
			event.organizationId,
			event.userId
		);
		if (purposes.length === 0) return;
		this.logger.log(
			`Unlinked the ${purposes.join(', ')} wallet of organization ${event.organizationId} that removed member ${event.userId} had linked`
		);
	}
}
