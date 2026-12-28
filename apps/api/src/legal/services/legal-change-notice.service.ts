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
	LEGAL_DOCUMENT_KINDS,
	LegalDocumentVariant,
	legalDocumentPath,
	type ResolvedLegalDocument,
} from '@snapflow/legal';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { errorMessage } from '../../common/utils/error/error.util';
import { addDays } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { EMAIL_CATEGORY } from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import {
	enqueueLegalChangeNotice,
	legalChangeNoticeKey,
} from '../../notification/utils/notice-outbox.util';
import { User } from '../../user/entities/user.entity';
import {
	LEGAL_CHANGE_NOTICE,
	LEGAL_CHANGE_NOTICE_COPY,
	LEGAL_CHANGE_NOTICE_DATE_FORMAT,
	LEGAL_CHANGE_NOTICE_POLICY,
	LEGAL_CHANGE_OBJECTION_KINDS,
	LegalChangeNoticeEvents,
} from '../constants/legal-change-notice.constants';
import { LegalChangeNoticeEvent } from '../events/legal-change-notice.event';
import { legalChangeNoticeRecipients } from '../queries/legal-change-notice.query';
import { LegalDocumentService } from './legal-document.service';

function published(document: ResolvedLegalDocument, now: Date): boolean {
	const { publishedAt } = document.metadata;
	return publishedAt !== undefined && Date.parse(publishedAt) <= now.getTime();
}

@Injectable()
export class LegalChangeNoticeService {
	private readonly logger = new Logger(LegalChangeNoticeService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly documents: LegalDocumentService,
		private readonly email: EmailService,
		private readonly config: TypedConfigService
	) {}

	async scan(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const failures: Error[] = [];
		for (const kind of LEGAL_DOCUMENT_KINDS) {
			const upcoming = this.documents.upcoming(kind, now);
			if (!upcoming || !published(upcoming, now)) continue;
			try {
				await this.enqueue(manager, upcoming, now);
			} catch (error) {
				failures.push(
					new Error(
						`Change notices for ${kind} version ${upcoming.metadata.version} could not be queued: ${errorMessage(error)}`,
						{ cause: error }
					)
				);
			}
		}
		if (failures.length > 0) {
			throw new AggregateError(
				failures,
				`Queuing legal change notices failed for ${failures.length} documents`
			);
		}
	}

	@OnAsyncEvent({ event: LegalChangeNoticeEvents.NOTICE })
	@IsolatedEntityManagerContext()
	async send({ userId, kind, version }: LegalChangeNoticeEvent): Promise<void> {
		const upcoming = this.documents.upcoming(kind, new Date());
		if (upcoming?.metadata.version !== version) {
			this.logger.warn(
				`Skipped the ${kind} change notice for version ${version}: it is no longer the upcoming version`
			);
			return;
		}
		const user = await this.entityManager.findOne(
			User,
			{ id: userId },
			{ fields: ['email'], disableIdentityMap: true }
		);
		if (!user) return;
		const { title, effectiveAt, summary } = upcoming.metadata;
		const effectiveDate = LEGAL_CHANGE_NOTICE_DATE_FORMAT.format(
			new Date(effectiveAt)
		);
		await this.email.sendNotice({
			category: EMAIL_CATEGORY.LEGAL_NOTICE,
			noticeId: legalChangeNoticeKey(kind, version, userId),
			recipient: user.email,
			subject: `Changes to the Snapflow ${title} take effect on ${effectiveDate}`,
			heading: `Changes to the ${title}`,
			paragraphs: [
				`We are updating the Snapflow ${title}. The new version takes effect on ${effectiveDate}.`,
				LEGAL_CHANGE_NOTICE_COPY.CHANGES_INTRO,
				...summary,
				this.choice(upcoming),
			],
			note: LEGAL_CHANGE_NOTICE_COPY.NOTE,
			footerNote: LEGAL_CHANGE_NOTICE_COPY.FOOTER,
			action: {
				label: LEGAL_CHANGE_NOTICE_COPY.ACTION_LABEL,
				url: `${this.config.getOrThrow('websiteUrl')}${legalDocumentPath(kind, LegalDocumentVariant.NEXT)}`,
			},
		});
	}

	private async enqueue(
		manager: EntityManager,
		document: ResolvedLegalDocument,
		now: Date
	): Promise<void> {
		const { kind } = document;
		const { version, effectiveAt } = document.metadata;
		const { audience, noticeDays } = LEGAL_CHANGE_NOTICE_POLICY[kind];
		const noticeKeyPrefix = legalChangeNoticeKey(kind, version, '');
		let queued = 0;
		for (
			let batch = 0;
			batch < LEGAL_CHANGE_NOTICE.MAXIMUM_BATCHES;
			batch += 1
		) {
			const userIds = await legalChangeNoticeRecipients(manager, {
				audience,
				noticeKeyPrefix,
				limit: LEGAL_CHANGE_NOTICE.BATCH_SIZE,
			});
			for (const userId of userIds) {
				await enqueueLegalChangeNotice(
					manager,
					new LegalChangeNoticeEvent(userId, kind, version)
				);
			}
			queued += userIds.length;
			if (userIds.length < LEGAL_CHANGE_NOTICE.BATCH_SIZE) break;
		}
		if (queued === 0) return;
		this.logger.log(
			`Queued ${queued} change notices for ${kind} version ${version}`
		);
		if (Date.parse(effectiveAt) < addDays(now, noticeDays).getTime()) {
			this.logger.warn(
				`${kind} version ${version} takes effect on ${effectiveAt}, less than the ${noticeDays} days of notice the documents promise`
			);
		}
	}

	private choice({ kind }: ResolvedLegalDocument): string {
		const choice = LEGAL_CHANGE_NOTICE_COPY.CHOICE[kind];
		const email = this.config.get('legalEntity').email;
		return LEGAL_CHANGE_OBJECTION_KINDS.has(kind) && email
			? `${choice} ${LEGAL_CHANGE_NOTICE_COPY.objectionContact(email)}`
			: choice;
	}
}
