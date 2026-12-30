/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { TransactionPropagation } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { SUPPORT_EMAIL } from '@snapflow/schemas/common/constants/support.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { UserEvents } from '../constants/user-events.constants';
import type { OnboardingProgressDto } from '../dto/onboarding-progress.dto';
import { User } from '../entities/user.entity';
import { SystemRole } from '../enums/system-role.enum';
import { UserAccessStatus } from '../enums/user-access-status.enum';
import { UserErrorCode } from '../enums/user-error-code.enum';
import { UserAuthorizationChangedEvent } from '../events/user-authorization-changed.event';
import { UserDeletedEvent } from '../events/user-deleted.event';
import { releaseRestrictedEvidenceAccess } from '../utils/restricted-evidence-holder.util';
import { isBanActive } from '../utils/user-ban.util';
import { userNotFound } from '../utils/user-error.util';

@Injectable()
export class UserService {
	constructor(
		private readonly eventEmitter: EventEmitter2,
		private readonly entityManager: EntityManager
	) {}

	async findOldestAdministrator(): Promise<User | null> {
		return this.entityManager.findOne(
			User,
			{ role: SystemRole.ADMIN, banned: false },
			{ orderBy: { createdAt: 'ASC' } }
		);
	}

	findOne(id: string): Promise<User | null> {
		return this.entityManager.findOne(User, { id });
	}

	findOneOrFail(id: string): Promise<User> {
		return this.entityManager.findOneOrFail(User, { id });
	}

	findOneByEmail(email: string): Promise<User | null> {
		return this.entityManager.findOne(User, { email: email.toLowerCase() });
	}

	async hasRestrictedEvidenceHolder(): Promise<boolean> {
		return (
			(await this.entityManager.count(User, {
				restrictedEvidenceAccess: true,
			})) > 0
		);
	}

	async provisionAdministrator(userId: string): Promise<void> {
		await this.entityManager.transactional(
			async (manager) => {
				const user = await manager.findOneOrFail(User, { id: userId });
				user.role = SystemRole.ADMIN;
				user.accessStatus = UserAccessStatus.APPROVED;
				user.emailVerified = true;
				user.restrictedEvidenceAccess = true;
			},
			{ propagation: TransactionPropagation.REQUIRED }
		);
		this.eventEmitter.emit(
			UserEvents.AUTHORIZATION_CHANGED,
			new UserAuthorizationChangedEvent(userId)
		);
	}

	releaseRestrictedEvidenceAccess(userId: string): Promise<boolean> {
		return this.entityManager
			.fork()
			.transactional((manager) =>
				releaseRestrictedEvidenceAccess(manager, userId)
			);
	}

	async recordOnboardingProgress(
		userId: string,
		progress: OnboardingProgressDto
	): Promise<User> {
		const user = await this.findUserOrFail(userId);
		user.onboardingGoal = progress.goal;
		user.onboardingStep = progress.step;
		await this.entityManager.flush();
		return user;
	}

	async completeOnboarding(userId: string): Promise<User> {
		const user = await this.findUserOrFail(userId);
		user.onboardingCompletedAt ??= new Date();
		await this.entityManager.flush();
		return user;
	}

	async assertActive(userId: string): Promise<User> {
		const user = await this.findUserOrFail(userId);
		if (isBanActive(user)) {
			throw new ForbiddenException(
				apiError(
					UserErrorCode.ACCOUNT_SUSPENDED,
					user.banReason
						? `Your account is suspended. Reason: ${user.banReason}. Contact ${SUPPORT_EMAIL} to appeal.`
						: `Your account is suspended. Contact ${SUPPORT_EMAIL} to appeal.`
				)
			);
		}
		return user;
	}

	async recordLogin(userId: string): Promise<void> {
		await this.entityManager
			.fork()
			.nativeUpdate(User, { id: userId }, { lastLoginAt: new Date() });
	}

	notifyAuthenticationDeleted(userId: string): void {
		this.eventEmitter.emit(UserEvents.DELETED, new UserDeletedEvent(userId));
	}

	private async findUserOrFail(id: string): Promise<User> {
		const user = await this.findOne(id);
		if (!user) throw new NotFoundException(userNotFound(id));
		return user;
	}
}
