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
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { softDeleteOrganizationsLocked } from '../../organization/better-auth/organization-deletion';
import { OrganizationOwnershipService } from '../../organization/services/organization-ownership.service';
import { PersonalOrganizationService } from '../../organization/services/personal-organization.service';
import { HeldFundsService } from '../../settlement/services/funds/held-funds.service';
import {
	accountDeletionAllowed,
	accountDeletionForfeitMax,
	accountDeletionState,
	assertNoAccountLiveResources,
} from '../better-auth/account/account-deletion';
import type { Auth } from '../better-auth/better-auth.config';
import { InjectBetterAuth } from '../better-auth/better-auth.provider';

@Injectable()
export class AccountRemovalService {
	private readonly logger = new Logger(AccountRemovalService.name);

	constructor(
		@InjectBetterAuth() private readonly auth: Auth,
		private readonly entityManager: EntityManager,
		private readonly eventEmitter: EventEmitter2,
		private readonly ownership: OrganizationOwnershipService,
		private readonly heldFunds: HeldFundsService,
		private readonly personalOrganizations: PersonalOrganizationService,
		private readonly config: TypedConfigService
	) {}

	async removeIfUnblocked(
		userId: string,
		waived: MicroUsd | null
	): Promise<boolean> {
		if (!(await this.unblocked(userId, waived))) return false;
		await this.remove(userId);
		return true;
	}

	async unblocked(userId: string, waived: MicroUsd | null): Promise<boolean> {
		const state = await accountDeletionState(
			{ ownership: this.ownership, heldFunds: this.heldFunds },
			userId
		);
		if (
			!accountDeletionAllowed(
				state,
				accountDeletionForfeitMax(this.config),
				waived
			)
		) {
			this.logger.warn(
				`Account ${userId} still owns organizations, resources or funds; keeping it`
			);
			return false;
		}
		return true;
	}

	async settledOwnedOrganizations(
		userId: string
	): Promise<readonly string[] | null> {
		const { liveResources, heldFunds } = await accountDeletionState(
			{ ownership: this.ownership, heldFunds: this.heldFunds },
			userId
		);
		if (liveResources.length > 0 || heldFunds.length > 0) {
			this.logger.log(
				`Account ${userId} still owns ${[...liveResources, ...heldFunds].join(', ')}; keeping it until they are gone`
			);
			return null;
		}
		const owned = await this.ownership.findSoleOwnedOrganizations(userId);
		return owned.map(({ id }) => id);
	}

	async remove(
		userId: string,
		ownedOrganizationIds: readonly string[] = []
	): Promise<void> {
		const context = await this.auth.$context;
		const personal = await this.personalOrganizations.find(userId);
		await softDeleteOrganizationsLocked(
			{
				entityManager: this.entityManager,
				eventEmitter: this.eventEmitter,
				ownership: this.ownership,
			},
			context,
			personal ? [...ownedOrganizationIds, personal.id] : ownedOrganizationIds,
			assertNoAccountLiveResources,
			() => context.internalAdapter.deleteUser(userId)
		);
	}
}
