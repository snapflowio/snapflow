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
import {
	accountDeletionForfeitMax,
	accountDeletionPlan,
} from '../../auth/better-auth/account/account-deletion';
import { SCHEDULED_ACCOUNT_DELETION } from '../../auth/constants/account-deletion.constants';
import { AccountDeletionPlan } from '../../auth/enums/account-deletion-plan.enum';
import { errorMessage } from '../../common/utils/error/error.util';
import { keysetRows } from '../../common/utils/pagination/keyset-pages.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	ACCOUNT_NOTICE_FOOTER,
	EMAIL_CATEGORY,
} from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import { RedisLockProvider } from '../../infra/redis/providers/redis-lock.provider';
import { LEGAL_EMAIL_DATE_FORMAT } from '../../legal/constants/consumer-declaration.constants';
import { OrganizationOwnershipService } from '../../organization/services/organization-ownership.service';
import { OrganizationSuspensionService } from '../../organization/services/organization-suspension.service';
import { User } from '../../user/entities/user.entity';
import {
	ACCOUNT_CLOSURE,
	ACCOUNT_CLOSURE_FACET,
	ACCOUNT_DELETION_EXPIRED_EMAIL,
	accountClosureLockKey,
} from '../constants/account-closure.constants';
import type { AccountClosure } from '../entities/account-closure.entity';
import {
	accountClosuresAfter,
	clearFacet,
	contractEndDue,
	finalizeDeletedAccount,
	findAccountClosure,
	writeMissingTombstones,
} from '../queries/account-closure.query';
import {
	AccountClosureService,
	type ClosingAccount,
} from './account-closure.service';
import { OrganizationTeardownService } from './organization-teardown.service';

type ClosureStep = (
	user: ClosingAccount,
	closure: AccountClosure,
	now: Date
) => Promise<void>;

const DELETABLE_PLANS: readonly AccountDeletionPlan[] = [
	AccountDeletionPlan.READY,
	AccountDeletionPlan.FORFEIT,
];

@Injectable()
export class AccountClosureJobService {
	private readonly logger = new Logger(AccountClosureJobService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly closures: AccountClosureService,
		private readonly ownership: OrganizationOwnershipService,
		private readonly suspensions: OrganizationSuspensionService,
		private readonly teardown: OrganizationTeardownService,
		private readonly email: EmailService,
		private readonly locks: RedisLockProvider
	) {}

	async advancePending(): Promise<void> {
		await this.suspensions.liftStaleContractEnded();
		await this.forEachClosure(false, (user, closure, now) =>
			this.advance(user, closure, now)
		);
	}

	async closeEndedAccounts(): Promise<void> {
		await writeMissingTombstones(this.entityManager.fork());
		await this.forEachClosure(true, (user, closure, now) =>
			this.closeEnded(user, closure, now)
		);
	}

	private async forEachClosure(
		contractEndDue: boolean,
		step: ClosureStep
	): Promise<void> {
		const manager = this.entityManager.fork();
		const startedAt = await databaseNow(manager);
		const failures: Error[] = [];
		for await (const { userId } of keysetRows({
			limit: ACCOUNT_CLOSURE.BATCH_SIZE,
			load: (after: string | null, limit) =>
				accountClosuresAfter(
					manager,
					after,
					limit,
					contractEndDue ? startedAt : undefined
				),
			keyOf: (row) => row.userId,
		})) {
			try {
				await this.unlessBusy(userId, step);
			} catch (error) {
				failures.push(
					new Error(
						`The closure of account ${userId} could not advance: ${errorMessage(error)}`,
						{ cause: error }
					)
				);
			}
		}
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Advancing ${failures.length} account closures failed`
			);
		}
	}

	private async unlessBusy(userId: string, step: ClosureStep): Promise<void> {
		await this.locks.runExclusive(
			accountClosureLockKey(userId),
			ACCOUNT_CLOSURE.LEASE_SECONDS,
			async () => {
				const manager = this.entityManager.fork();
				const closure = await findAccountClosure(manager, userId);
				if (!closure) return;
				const user = await manager.findOne(
					User,
					{ id: userId },
					{ fields: ['id', 'email'] }
				);
				if (!user) {
					await finalizeDeletedAccount(manager, userId);
					this.logger.log(
						`Recorded the finished deletion of account ${userId}`
					);
					return;
				}
				await step(user, closure, await databaseNow(manager));
			}
		);
	}

	private async advance(
		user: ClosingAccount,
		closure: AccountClosure,
		now: Date
	): Promise<void> {
		if (closure.deletingAt) {
			await clearFacet(
				this.entityManager.fork(),
				user.id,
				ACCOUNT_CLOSURE_FACET.DELETING
			);
		}
		if (closure.contractEndedAt) {
			await this.suspensions.suspendContractEnded(user.id);
		}
		if (closure.scheduledAt && closure.expiresAt) {
			await this.advanceScheduled(
				user,
				closure.scheduledAt,
				closure.expiresAt,
				now
			);
		}
	}

	private async advanceScheduled(
		user: ClosingAccount,
		scheduledAt: Date,
		expiresAt: Date,
		now: Date
	): Promise<void> {
		if (expiresAt <= now) {
			await this.sendExpired(user, scheduledAt);
			await clearFacet(
				this.entityManager.fork(),
				user.id,
				ACCOUNT_CLOSURE_FACET.SCHEDULED
			);
			this.logger.log(`The scheduled deletion of account ${user.id} expired`);
			return;
		}
		const state = await this.closures.state(user.id);
		const plan = accountDeletionPlan(
			state,
			accountDeletionForfeitMax(this.config)
		);
		if (!DELETABLE_PLANS.includes(plan)) return;
		const removed = await this.closures.removeWhileLocked(
			user,
			state.customerFunds.isPositive()
				? { amount: state.customerFunds, acceptedAt: scheduledAt }
				: null
		);
		if (!removed) {
			throw new Error('The account changed while it was being deleted');
		}
		this.logger.log(
			`Deleted account ${user.id} after its scheduled withdrawal`
		);
	}

	private async closeEnded(
		user: ClosingAccount,
		closure: AccountClosure,
		now: Date
	): Promise<void> {
		if (!closure.exportUntil || closure.exportUntil > now) return;
		const organizationIds = await this.suspensions.suspendContractEnded(
			user.id
		);
		for (const organizationId of organizationIds) {
			if (!(await this.stillEnded(user.id, organizationIds))) return;
			await this.teardown.tearDown(organizationId);
		}
		if (!(await this.stillEnded(user.id, organizationIds))) return;
		if (await this.closures.removeContractEnded(user.id, now)) {
			this.logger.log(`Deleted account ${user.id} after its contract ended`);
		}
	}

	private async stillEnded(
		userId: string,
		organizationIds: readonly string[]
	): Promise<boolean> {
		const manager = this.entityManager.fork();
		const ended =
			(await contractEndDue(manager, userId, await databaseNow(manager))) &&
			(await this.suspensions.onlyContractEnded(organizationIds));
		if (!ended) {
			this.logger.log(
				`The contract end of account ${userId} was lifted or one of its organizations is under another suspension; keeping the account and what is left of its organizations`
			);
		}
		return ended;
	}

	private async sendExpired(
		user: ClosingAccount,
		scheduledAt: Date
	): Promise<void> {
		await this.email.sendNotice({
			category: EMAIL_CATEGORY.ACCOUNT_NOTICE,
			noticeId: `${ACCOUNT_CLOSURE.EXPIRED_NOTICE_KEY}/${user.id}/${scheduledAt.getTime()}`,
			recipient: user.email,
			subject: ACCOUNT_DELETION_EXPIRED_EMAIL.SUBJECT,
			heading: ACCOUNT_DELETION_EXPIRED_EMAIL.SUBJECT,
			paragraphs: [
				`On ${LEGAL_EMAIL_DATE_FORMAT.format(scheduledAt)} you asked to withdraw everything from the Snapflow account ${user.email} and then delete it.`,
				'The withdrawal was not finished in time, so the request expired and the account stays as it is.',
			],
			note: ACCOUNT_DELETION_EXPIRED_EMAIL.NOTE,
			footerNote: ACCOUNT_NOTICE_FOOTER,
			action: {
				label: ACCOUNT_DELETION_EXPIRED_EMAIL.ACTION,
				url: `${this.config.getOrThrow('dashboardUrl')}${SCHEDULED_ACCOUNT_DELETION.SETTINGS_PATH}`,
			},
		});
	}
}
