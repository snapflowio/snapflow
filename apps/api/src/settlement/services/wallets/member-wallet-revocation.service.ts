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
import { errorMessage } from '../../../common/utils/error/error.util';
import { OrganizationEvents } from '../../../organization/constants/organization-events.constants';
import { Member } from '../../../organization/entities/member.entity';
import { OrganizationMembershipChangedEvent } from '../../../organization/events/organization-membership-changed.event';
import {
	type FormerMember,
	formerMembersWithWallets,
} from '../../queries/wallets/former-member-wallets.query';
import { PaymentWalletService } from './payment-wallet.service';
import { TeamWalletService } from './team-wallet.service';

const DELETED_ACCOUNT_LABEL = 'a deleted account';

function formerMemberLabel(userId: string | null): string {
	return userId ? `removed member ${userId}` : DELETED_ACCOUNT_LABEL;
}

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
		if (!membership) await this.revoke(event);
	}

	async revokeFormerMembers(): Promise<void> {
		for (const former of await formerMembersWithWallets(
			this.entityManager.fork()
		)) {
			try {
				await this.revoke(former);
			} catch (error) {
				this.logger.error(
					`Revoking the wallets of ${formerMemberLabel(former.userId)} of organization ${former.organizationId} failed; retrying on the next run: ${errorMessage(error)}`
				);
			}
		}
	}

	private async revoke({
		organizationId,
		userId,
	}: FormerMember): Promise<void> {
		const revoked = await this.teamWallets.revokeMember(organizationId, userId);
		if (revoked > 0) {
			this.logger.log(
				`Stopped relaying the ${revoked} team wallet keys of ${formerMemberLabel(userId)} of organization ${organizationId}; a team admin removes them from the Safe`
			);
		}
		if (await this.payoutWallets.unlinkMemberWallet(organizationId, userId)) {
			this.logger.log(
				`Unlinked the payout wallet of organization ${organizationId} that ${formerMemberLabel(userId)} had linked`
			);
		}
	}
}
