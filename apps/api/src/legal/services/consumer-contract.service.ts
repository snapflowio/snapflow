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
import {
	LegalDocumentKind,
	legalDocumentSourceUrl,
	type ResolvedLegalDocument,
} from '@snapflow/legal';
import {
	CANCELLATION_PAGE_PATH,
	IMMEDIATE_PERFORMANCE_REQUEST_TEXT,
} from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { BUILD_PROVENANCE } from '../../config/constants/build-provenance.constants';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { EmailService } from '../../infra/email/services/email.service';
import type { EmailAttachment } from '../../infra/email/types/email.types';
import { Organization } from '../../organization/entities/organization.entity';
import { LEGAL_EMAIL_DATE_FORMAT } from '../constants/consumer-declaration.constants';
import { LegalAcceptanceEvents } from '../constants/legal-acceptance.constants';
import { LegalAcceptance } from '../entities/legal-acceptance.entity';
import type { ImmediatePerformanceConfirmationEvent } from '../events/immediate-performance-confirmation.event';
import { LegalDocumentService } from './legal-document.service';

const ATTACHMENT_EXTENSION = '.md';

function attachment(document: ResolvedLegalDocument): EmailAttachment {
	return {
		filename: `${document.kind}-${document.metadata.version}${ATTACHMENT_EXTENSION}`,
		content: document.text,
	};
}

@Injectable()
export class ConsumerContractService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly documents: LegalDocumentService,
		private readonly config: TypedConfigService,
		private readonly email: EmailService
	) {}

	cancellationUrl(): string {
		return `${this.config.getOrThrow('websiteUrl')}${CANCELLATION_PAGE_PATH}`;
	}

	@OnAsyncEvent({ event: LegalAcceptanceEvents.CONFIRM_IMMEDIATE_PERFORMANCE })
	@IsolatedEntityManagerContext()
	async handleImmediatePerformanceRequested({
		acceptanceId,
		organizationId,
		recipient,
	}: ImmediatePerformanceConfirmationEvent): Promise<void> {
		const acceptance = await this.entityManager.findOne(
			LegalAcceptance,
			{ id: acceptanceId },
			{ disableIdentityMap: true }
		);
		if (!acceptance) return;
		await this.confirmImmediatePerformance(
			acceptance,
			organizationId,
			recipient
		);
	}

	async confirmImmediatePerformance(
		acceptance: LegalAcceptance,
		organizationId: string,
		recipient: string
	): Promise<void> {
		const organization = await this.entityManager
			.fork()
			.findOneOrFail(Organization, { id: organizationId });
		const documents = [
			this.documents.current(LegalDocumentKind.TERMS, acceptance.acceptedAt),
			this.documents.current(
				LegalDocumentKind.CONSUMER_INFORMATION,
				acceptance.acceptedAt
			),
		];
		await this.email.sendConsumerContractConfirmation({
			acceptanceId: acceptance.id,
			recipient,
			organizationName: organization.name,
			requestedAt: LEGAL_EMAIL_DATE_FORMAT.format(acceptance.acceptedAt),
			requestText: IMMEDIATE_PERFORMANCE_REQUEST_TEXT,
			documents: documents.map((document) => ({
				title: document.metadata.title,
				version: document.metadata.version,
				sha256: document.sha256,
				sourceUrl: legalDocumentSourceUrl(
					document,
					BUILD_PROVENANCE.sourceRevision
				),
			})),
			cancellationUrl: this.cancellationUrl(),
			attachments: documents.map(attachment),
		});
	}
}
