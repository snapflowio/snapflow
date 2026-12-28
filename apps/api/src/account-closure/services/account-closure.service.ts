/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { randomUUID } from 'node:crypto';
import { EntityManager } from '@mikro-orm/postgresql';
import { ConflictException, Injectable } from '@nestjs/common';
import type { Address } from 'viem';
import {
	type AccountDeletionState,
	accountDeletionForfeitMax,
	accountDeletionPlan,
	accountDeletionState,
	assertAccountStateDeletable,
} from '../../auth/better-auth/account/account-deletion';
import { AccountDeletionErrorCode } from '../../auth/constants/account-deletion.constants';
import type {
	AccountDeletionBlockersDto,
	ScheduledAccountDeletionDto,
} from '../../auth/dto/deletion-blockers.dto';
import { AccountDeletionPlan } from '../../auth/enums/account-deletion-plan.enum';
import { AccountRemovalService } from '../../auth/services/account-removal.service';
import { apiError } from '../../common/utils/error/api-error.util';
import { addDays } from '../../common/utils/time.util';
import type { MicroUsd } from '../../common/values/micro-usd.value';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { OrganizationOwnershipService } from '../../organization/services/organization-ownership.service';
import { HeldFundsService } from '../../settlement/services/funds/held-funds.service';
import { User } from '../../user/entities/user.entity';
import {
	ACCOUNT_CLOSURE,
	ACCOUNT_CLOSURE_FACET,
	AccountClosureErrorCode,
	accountClosureLockKey,
} from '../constants/account-closure.constants';
import type { AccountClosure } from '../entities/account-closure.entity';
import {
	clearDeletionAttemptOfLiveUser,
	clearFacet,
	type ForfeitWaiver,
	findAccountClosure,
	lockAccountClosure,
	markDeleting,
	recordDeletedAccount,
	recordSchedule,
	type ScheduledClosure,
} from '../queries/account-closure.query';
import { usd } from '../utils/account-closure-format.util';

export type ClosingAccount = Pick<User, 'id' | 'email'>;

const NOT_WITHDRAWABLE_MESSAGE = {
	FORFEITABLE:
		'The balance is small enough to give up, or to withdraw in Billing first. Nothing needs scheduling.',
	NO_FUNDS:
		'The account holds no funds to withdraw. Delete it directly instead.',
} as const;

function toScheduledAccountDeletionDto(
	closure: Pick<
		AccountClosure,
		'scheduledAt' | 'expiresAt' | 'destinationAddress'
	> | null
): ScheduledAccountDeletionDto | null {
	if (
		!(closure?.scheduledAt && closure.expiresAt && closure.destinationAddress)
	) {
		return null;
	}
	return {
		scheduledAt: closure.scheduledAt.toISOString(),
		expiresAt: closure.expiresAt.toISOString(),
		destinationAddress: closure.destinationAddress,
	};
}

@Injectable()
export class AccountClosureService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly ownership: OrganizationOwnershipService,
		private readonly heldFunds: HeldFundsService,
		private readonly accounts: AccountRemovalService,
		private readonly locks: RedisLockProvider
	) {}

	async blockers(userId: string): Promise<AccountDeletionBlockersDto> {
		const forfeitMax = accountDeletionForfeitMax(this.config);
		const [state, closure] = await Promise.all([
			this.state(userId),
			findAccountClosure(this.entityManager.fork(), userId),
		]);
		return {
			sharedOrganizations: state.sharedOrganizations,
			liveResources: state.liveResources,
			heldFunds: state.heldFunds,
			plan: accountDeletionPlan(state, forfeitMax),
			customerFundsMicroUsd: state.customerFunds.toString(),
			forfeitMaxMicroUsd: forfeitMax.toString(),
			forfeitableCreditMicroUsd: state.forfeitableCredit.toString(),
			scheduledDeletion: toScheduledAccountDeletionDto(closure),
			resourcesDeletedAt: closure?.exportUntil?.toISOString() ?? null,
		};
	}

	async schedule(
		userId: string,
		destinationAddress: Address
	): Promise<ScheduledAccountDeletionDto> {
		const plan = this.planOf(await this.state(userId));
		if (plan !== AccountDeletionPlan.WITHDRAW) {
			throw new ConflictException(
				apiError(
					AccountDeletionErrorCode.NOT_WITHDRAWABLE,
					plan === AccountDeletionPlan.FORFEIT
						? NOT_WITHDRAWABLE_MESSAGE.FORFEITABLE
						: NOT_WITHDRAWABLE_MESSAGE.NO_FUNDS
				)
			);
		}
		const manager = this.entityManager.fork();
		const user = await this.account(manager, userId);
		const schedule = await this.locked(userId, async () => {
			const scheduledAt = await databaseNow(manager);
			const scheduled: ScheduledClosure = {
				scheduledAt,
				expiresAt: addDays(
					scheduledAt,
					this.config.getOrThrow('consumer').accountDeletionRequestDays
				),
				destinationAddress,
			};
			await recordSchedule(manager, user, scheduled);
			return scheduled;
		});
		return {
			scheduledAt: schedule.scheduledAt.toISOString(),
			expiresAt: schedule.expiresAt.toISOString(),
			destinationAddress,
		};
	}

	async cancel(userId: string): Promise<void> {
		await this.locked(userId, () =>
			clearFacet(
				this.entityManager.fork(),
				userId,
				ACCOUNT_CLOSURE_FACET.SCHEDULED
			)
		);
	}

	async forfeitAndDelete(userId: string, forfeit: MicroUsd): Promise<void> {
		const state = await this.state(userId);
		if (this.planOf(state) !== AccountDeletionPlan.FORFEIT) {
			throw new ConflictException(
				apiError(
					AccountDeletionErrorCode.NOT_FORFEITABLE,
					'The account holds more than can be given up. Withdraw it before deleting the account.'
				)
			);
		}
		if (!forfeit.equals(state.customerFunds)) {
			throw new ConflictException(
				apiError(
					AccountDeletionErrorCode.FUNDS_CHANGED,
					`The account now holds ${usd(state.customerFunds)}. Review the amount again before deleting.`
				)
			);
		}
		const manager = this.entityManager.fork();
		const user = await this.account(manager, userId);
		const waiver = { amount: forfeit, acceptedAt: await databaseNow(manager) };
		const removed = await this.locked(userId, () =>
			this.removeWhileLocked(user, waiver)
		);
		if (!removed) {
			throw new ConflictException(
				apiError(
					AccountDeletionErrorCode.NOT_DELETED,
					'The account changed while it was being deleted. Review what blocks the deletion and try again.'
				)
			);
		}
	}

	async removeWhileLocked(
		user: ClosingAccount,
		waiver: ForfeitWaiver | null
	): Promise<boolean> {
		const manager = this.entityManager.fork();
		const deletionAttemptId = randomUUID();
		await markDeleting(manager, user.id, {
			deletionAttemptId,
			deletingAt: await databaseNow(manager),
			email: user.email,
			waiver,
		});
		try {
			return (
				(await this.accounts.unblocked(user.id, waiver?.amount ?? null)) &&
				(await this.removeUnderClosureLock(
					user.id,
					[],
					(closure) => closure.deletionAttemptId === deletionAttemptId
				))
			);
		} finally {
			await clearDeletionAttemptOfLiveUser(manager, user.id, deletionAttemptId);
		}
	}

	async removeContractEnded(userId: string, dueBy: Date): Promise<boolean> {
		const organizationIds =
			await this.accounts.settledOwnedOrganizations(userId);
		return (
			organizationIds !== null &&
			(await this.removeUnderClosureLock(
				userId,
				organizationIds,
				(closure) =>
					closure.exportUntil !== null && closure.exportUntil <= dueBy
			))
		);
	}

	private async removeUnderClosureLock(
		userId: string,
		organizationIds: readonly string[],
		stillIntended: (closure: AccountClosure) => boolean
	): Promise<boolean> {
		const transaction = this.entityManager.fork();
		await transaction.begin();
		try {
			const closure = await lockAccountClosure(transaction, userId);
			if (!(closure && stillIntended(closure))) return false;
			await this.accounts.remove(userId, organizationIds);
			await recordDeletedAccount(transaction, userId, closure);
			await transaction.commit();
			return true;
		} finally {
			if (transaction.isInTransaction()) await transaction.rollback();
		}
	}

	state(userId: string): Promise<AccountDeletionState> {
		return accountDeletionState(
			{ ownership: this.ownership, heldFunds: this.heldFunds },
			userId
		);
	}

	planOf(state: AccountDeletionState): AccountDeletionPlan {
		const plan = accountDeletionPlan(
			state,
			accountDeletionForfeitMax(this.config)
		);
		if (plan === AccountDeletionPlan.BLOCKED) {
			assertAccountStateDeletable(state);
		}
		return plan;
	}

	private async locked<Result>(
		userId: string,
		step: () => Promise<Result>
	): Promise<Result> {
		const lease = await this.locks.acquireWithin(
			accountClosureLockKey(userId),
			ACCOUNT_CLOSURE.LEASE_SECONDS,
			ACCOUNT_CLOSURE.REQUEST_WAIT_MILLISECONDS
		);
		if (!lease) {
			throw new ConflictException(
				apiError(
					AccountClosureErrorCode.BUSY,
					'Snapflow is working on the closure of this account right now. Nothing was changed. Try again in a few minutes.'
				)
			);
		}
		return this.locks.holding(lease, step);
	}

	private account(
		manager: EntityManager,
		userId: string
	): Promise<ClosingAccount> {
		return manager.findOneOrFail(
			User,
			{ id: userId },
			{ fields: ['id', 'email'] }
		);
	}
}
