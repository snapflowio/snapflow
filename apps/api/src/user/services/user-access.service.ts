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
import { settleSequentially } from '../../common/utils/concurrency/sequential-async.util';
import { errorMessage } from '../../common/utils/error/error.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	ACCESS_NOTICE_FOOTER,
	EMAIL_CATEGORY,
} from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import {
	Invitation,
	PENDING_INVITATION_STATUS,
} from '../../organization/entities/invitation.entity';
import { SignupMode } from '../../settings/constants/settings.constants';
import { SettingsService } from '../../settings/services/settings.service';
import { USER_ACCESS_EMAIL } from '../constants/user-access.constants';
import { User } from '../entities/user.entity';
import { UserAccessStatus } from '../enums/user-access-status.enum';

export interface StoredUserAccess {
	email: string;
	accessStatus: UserAccessStatus;
}

export interface UserAccessStore {
	find(userId: string): Promise<StoredUserAccess | null>;
	admit(userId: string): Promise<boolean>;
}

type AccessRecipient = Pick<User, 'id' | 'email'>;

@Injectable()
export class UserAccessService {
	private readonly logger = new Logger(UserAccessService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly settings: SettingsService,
		private readonly email: EmailService,
		private readonly config: TypedConfigService
	) {}

	async signupStatus(email: string): Promise<UserAccessStatus | null> {
		const { signupMode } = await this.settings.get();
		if (signupMode === SignupMode.OPEN) return UserAccessStatus.APPROVED;
		if (await this.hasPendingInvitation(email)) {
			return UserAccessStatus.APPROVED;
		}
		return signupMode === SignupMode.WAITLIST ? UserAccessStatus.PENDING : null;
	}

	async sessionStatus(
		userId: string,
		store: UserAccessStore = this.entityStore()
	): Promise<UserAccessStatus> {
		const user = await store.find(userId);
		if (!user) return UserAccessStatus.REJECTED;
		if (
			user.accessStatus !== UserAccessStatus.PENDING ||
			!(await this.admitsPending(user.email))
		) {
			return user.accessStatus;
		}
		if (await store.admit(userId)) return UserAccessStatus.APPROVED;
		return (
			(await store.find(userId))?.accessStatus ?? UserAccessStatus.REJECTED
		);
	}

	async notifyWaitlisted(user: AccessRecipient): Promise<void> {
		await this.notify(user, USER_ACCESS_EMAIL.WAITLISTED, null);
	}

	async notifyApproved(users: readonly AccessRecipient[]): Promise<void> {
		const dashboardUrl = this.config.get('dashboardUrl');
		const action = dashboardUrl
			? {
					label: USER_ACCESS_EMAIL.APPROVED.actionLabel,
					url: `${dashboardUrl}/${USER_ACCESS_EMAIL.APPROVED.actionPath}`,
				}
			: null;
		await settleSequentially(users, (user) =>
			this.notify(user, USER_ACCESS_EMAIL.APPROVED, action)
		);
	}

	private async admitsPending(email: string): Promise<boolean> {
		const { signupMode } = await this.settings.get();
		return (
			signupMode === SignupMode.OPEN || (await this.hasPendingInvitation(email))
		);
	}

	private async hasPendingInvitation(email: string): Promise<boolean> {
		const count = await this.entityManager.fork().count(Invitation, {
			email: email.toLowerCase(),
			status: PENDING_INVITATION_STATUS,
			expiresAt: { $gt: new Date() },
		});
		return count > 0;
	}

	private entityStore(): UserAccessStore {
		const manager = this.entityManager.fork();
		return {
			find: (userId) =>
				manager.findOne(
					User,
					{ id: userId },
					{ fields: ['accessStatus', 'email'], disableIdentityMap: true }
				),
			admit: async (userId) =>
				(await manager.nativeUpdate(
					User,
					{ id: userId, accessStatus: UserAccessStatus.PENDING },
					{
						accessStatus: UserAccessStatus.APPROVED,
						accessDecidedAt: new Date(),
					}
				)) > 0,
		};
	}

	private async notify(
		user: AccessRecipient,
		copy: (typeof USER_ACCESS_EMAIL)[keyof typeof USER_ACCESS_EMAIL],
		action: { label: string; url: string } | null
	): Promise<void> {
		try {
			await this.email.sendNotice({
				category: EMAIL_CATEGORY.ACCESS_NOTICE,
				noticeId: `${copy.noticeKey}/${user.id}`,
				recipient: user.email,
				subject: copy.subject,
				heading: copy.heading,
				paragraphs: copy.paragraphs,
				note: copy.note,
				action,
				footerNote: ACCESS_NOTICE_FOOTER,
			});
		} catch (error) {
			this.logger.error(
				`Could not email the ${copy.noticeKey} notice to user ${user.id}: ${errorMessage(error)}`
			);
		}
	}
}
