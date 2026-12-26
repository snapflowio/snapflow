/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable } from '@nestjs/common';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { TypedConfigService } from '../../config/services/typed-config.service';
import {
	ACCESS_NOTICE_FOOTER,
	EMAIL_CATEGORY,
} from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import { enqueueUserAccessNotice } from '../../notification/utils/notice-outbox.util';
import {
	Invitation,
	PENDING_INVITATION_STATUS,
} from '../../organization/entities/invitation.entity';
import { SignupMode } from '../../settings/enums/signup-mode.enum';
import { SettingsService } from '../../settings/services/settings.service';
import {
	USER_ACCESS_EMAIL,
	UserAccessNoticeEvents,
	type UserAccessNoticeKind,
} from '../constants/user-access.constants';
import { User } from '../entities/user.entity';
import { UserAccessStatus } from '../enums/user-access-status.enum';
import { UserAccessNoticeEvent } from '../events/user-access-notice.event';

const NOTICE_ACCESS_STATUS = {
	WAITLISTED: UserAccessStatus.PENDING,
	PENDING_REMINDER: UserAccessStatus.PENDING,
	APPROVED: UserAccessStatus.APPROVED,
} as const satisfies Record<UserAccessNoticeKind, UserAccessStatus>;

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

	notifyWaitlisted(user: Pick<User, 'id'>): Promise<void> {
		return enqueueUserAccessNotice(
			this.entityManager.fork(),
			new UserAccessNoticeEvent(user.id, 'WAITLISTED')
		);
	}

	@OnAsyncEvent({ event: UserAccessNoticeEvents.NOTICE })
	@IsolatedEntityManagerContext()
	async sendNotice({ userId, kind }: UserAccessNoticeEvent): Promise<void> {
		const user = await this.entityManager.findOne(
			User,
			{ id: userId },
			{ fields: ['email', 'accessStatus'], disableIdentityMap: true }
		);
		if (user?.accessStatus !== NOTICE_ACCESS_STATUS[kind]) return;
		await this.notify(user, kind);
	}

	async admitsPending(email: string): Promise<boolean> {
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
		kind: UserAccessNoticeKind
	): Promise<void> {
		const copy = USER_ACCESS_EMAIL[kind];
		await this.email.sendNotice({
			category: EMAIL_CATEGORY.ACCESS_NOTICE,
			noticeId: `${copy.noticeKey}/${user.id}`,
			recipient: user.email,
			subject: copy.subject,
			heading: copy.heading,
			paragraphs: copy.paragraphs,
			note: copy.note,
			action: this.signInAction(kind),
			footerNote: ACCESS_NOTICE_FOOTER,
		});
	}

	private signInAction(
		kind: UserAccessNoticeKind
	): { label: string; url: string } | null {
		const dashboardUrl = this.config.get('dashboardUrl');
		if (kind !== 'APPROVED' || !dashboardUrl) return null;
		return {
			label: USER_ACCESS_EMAIL.APPROVED.actionLabel,
			url: `${dashboardUrl}/${USER_ACCESS_EMAIL.APPROVED.actionPath}`,
		};
	}
}
