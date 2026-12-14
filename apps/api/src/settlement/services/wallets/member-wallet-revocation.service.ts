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
import { TeamWalletService } from './team-wallet.service';

@Injectable()
export class MemberWalletRevocationService {
	private readonly logger = new Logger(MemberWalletRevocationService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly payoutWallets: PaymentWalletService,
		private readonly teamWallets: TeamWalletService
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
		const revoked = await this.teamWallets.revokeMember(
			event.organizationId,
			event.userId
		);
		if (revoked > 0) {
			this.logger.log(
				`Stopped relaying the ${revoked} team wallet keys of removed member ${event.userId} of organization ${event.organizationId}; a team admin removes them from the Safe`
			);
		}
		if (
			await this.payoutWallets.unlinkMemberWallet(
				event.organizationId,
				event.userId
			)
		) {
			this.logger.log(
				`Unlinked the payout wallet of organization ${event.organizationId} that removed member ${event.userId} had linked`
			);
		}
	}
}
