/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	ForbiddenException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { LegalDocumentKind } from '@snapflow/legal';
import { CONTRACT_TERMINATION_VERIFICATION_ACTION } from '@snapflow/schemas/auth/constants/turnstile.constants';
import {
	CANCELLATION_PAGE_PATH,
	CANCELLATION_TOKEN_PARAMETER,
} from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import { WITHDRAWAL_PERIOD_DAYS } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { SECONDS_PER_HOUR } from '@snapflow/schemas/common/constants/time.constants';
import * as z from 'zod';
import {
	findAccountClosure,
	recordContractEnd,
} from '../../account-closure/queries/account-closure.query';
import { HumanVerificationService } from '../../auth/services/human-verification.service';
import { IsolatedEntityManagerContext } from '../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../common/decorators/on-async-event.decorator';
import { apiError } from '../../common/utils/error/api-error.util';
import { addDays, addSeconds } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import {
	ACCOUNT_NOTICE_FOOTER,
	EMAIL_CATEGORY,
} from '../../infra/email/constants/email.constants';
import { EmailService } from '../../infra/email/services/email.service';
import { SignedLinkTokenService } from '../../infra/encryption/services/signed-link-token.service';
import { enqueueRealtimeOutboxEvent } from '../../notification/utils/realtime-outbox.util';
import { OrganizationSuspensionService } from '../../organization/services/organization-suspension.service';
import { User } from '../../user/entities/user.entity';
import { LEGAL_EMAIL_DATE_FORMAT } from '../constants/consumer-declaration.constants';
import {
	CONTRACT_TERMINATION,
	CONTRACT_TERMINATION_ACCEPTANCE_KIND,
	CONTRACT_TERMINATION_COPY,
	CONTRACT_TERMINATION_EMAIL,
	CONTRACT_TERMINATION_LINK_INVALID_MESSAGE,
	CONTRACT_TERMINATION_VERIFICATION_FAILED_MESSAGE,
	ContractTerminationEvents,
	contractTerminationRequestKey,
} from '../constants/contract-termination.constants';
import type {
	ContractTerminationDto,
	ContractTerminationRequestReceiptDto,
	RequestContractTerminationDto,
} from '../dto/contract-termination.dto';
import type { LegalAcceptance } from '../entities/legal-acceptance.entity';
import {
	ContractTerminationKind,
	contractTerminationKindSchema,
} from '../enums/contract-termination-kind.enum';
import { LegalAcceptanceKind } from '../enums/legal-acceptance-kind.enum';
import { LegalAcceptanceMethod } from '../enums/legal-acceptance-method.enum';
import { LegalErrorCode } from '../enums/legal-error-code.enum';
import { ContractTerminationAcknowledgeEvent } from '../events/contract-termination-acknowledge.event';
import { ContractTerminationConfirmLinkEvent } from '../events/contract-termination-confirm-link.event';
import { firstTermsAcceptedAt } from '../queries/contract-termination.query';
import { acceptanceOfRequest } from '../queries/legal-acceptance.query';
import {
	type AcceptanceClient,
	LegalAcceptanceService,
} from './legal-acceptance.service';

const confirmClaimsSchema = z.object({
	userId: z.uuid(),
	kind: contractTerminationKindSchema,
	requestedAt: z.int(),
});

type ConfirmClaims = z.output<typeof confirmClaimsSchema>;

type Recipient = Pick<User, 'id' | 'email'>;

function confirmNoticeId({ userId, requestedAt }: ConfirmClaims): string {
	return `${CONTRACT_TERMINATION_EMAIL.CONFIRM_NOTICE_KEY}/${userId}/${requestedAt}`;
}

function recordedKindOf(acceptance: LegalAcceptance): ContractTerminationKind {
	return acceptance.kind === LegalAcceptanceKind.CONTRACT_WITHDRAWAL
		? ContractTerminationKind.WITHDRAWAL
		: ContractTerminationKind.CANCELLATION;
}

function invalidLink(): NotFoundException {
	return new NotFoundException(
		apiError(
			LegalErrorCode.CONTRACT_TERMINATION_LINK_INVALID,
			CONTRACT_TERMINATION_LINK_INVALID_MESSAGE
		)
	);
}

@Injectable()
export class ContractTerminationService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly humanVerification: HumanVerificationService,
		private readonly acceptances: LegalAcceptanceService,
		private readonly tokens: SignedLinkTokenService,
		private readonly email: EmailService,
		private readonly suspensions: OrganizationSuspensionService
	) {}

	async request(
		input: RequestContractTerminationDto,
		clientIp: string | undefined
	): Promise<ContractTerminationRequestReceiptDto> {
		const verified = await this.humanVerification.verify(
			input.humanVerificationToken,
			clientIp,
			CONTRACT_TERMINATION_VERIFICATION_ACTION
		);
		if (!verified) {
			throw new ForbiddenException(
				apiError(
					LegalErrorCode.CONTRACT_TERMINATION_VERIFICATION_FAILED,
					CONTRACT_TERMINATION_VERIFICATION_FAILED_MESSAGE
				)
			);
		}
		const requestedAt = new Date();
		const manager = this.entityManager.fork();
		const user = await manager.findOne(
			User,
			{ email: input.email.toLowerCase() },
			{ fields: ['id', 'email'] }
		);
		if (user) {
			const claims = new ContractTerminationConfirmLinkEvent(
				user.id,
				input.kind,
				requestedAt.getTime()
			);
			await enqueueRealtimeOutboxEvent(
				manager,
				{ topic: ContractTerminationEvents.CONFIRM_LINK, ...claims },
				confirmNoticeId(claims)
			);
		}
		return { requestedAt: requestedAt.toISOString() };
	}

	@OnAsyncEvent({ event: ContractTerminationEvents.CONFIRM_LINK })
	@IsolatedEntityManagerContext()
	async handleConfirmLinkRequested(
		claims: ContractTerminationConfirmLinkEvent
	): Promise<void> {
		const user = await this.entityManager.findOne(
			User,
			{ id: claims.userId },
			{ fields: ['id', 'email'], disableIdentityMap: true }
		);
		if (user) await this.sendConfirmLink(user, claims);
	}

	async confirm(
		token: string,
		client: AcceptanceClient
	): Promise<ContractTerminationDto> {
		const claims = this.tokens.verify(
			CONTRACT_TERMINATION.LINK_PURPOSE,
			token,
			confirmClaimsSchema,
			new Date()
		);
		if (!claims) throw invalidLink();
		const manager = this.entityManager.fork();
		const user = await manager.findOne(
			User,
			{ id: claims.userId },
			{ fields: ['id', 'email'] }
		);
		if (!user) throw invalidLink();
		const requestKey = contractTerminationRequestKey(
			claims.userId,
			claims.requestedAt
		);
		const used = await acceptanceOfRequest(manager, requestKey);
		if (used) return this.outcome(manager, used);
		const kind = await this.recordedKind(
			manager,
			user.id,
			claims.kind,
			await databaseNow(manager)
		);
		const exportDays =
			this.config.getOrThrow('consumer').contractTerminationExportDays;
		const { acceptance, created } = await manager.transactional(
			async (transaction) => {
				const recorded = await this.acceptances.recordOnce(
					{
						userId: user.id,
						organizationId: null,
						kind: CONTRACT_TERMINATION_ACCEPTANCE_KIND[kind],
						document: LegalDocumentKind.TERMS,
						method: LegalAcceptanceMethod.TERMINATION_FUNCTION,
						client,
					},
					requestKey,
					transaction
				);
				if (!recorded.created) return recorded;
				const { acceptedAt } = recorded.acceptance;
				const contractEnd = await recordContractEnd(transaction, user.id, {
					contractEndedAt: acceptedAt,
					exportUntil: addDays(acceptedAt, exportDays),
				});
				await enqueueRealtimeOutboxEvent(
					transaction,
					{
						topic: ContractTerminationEvents.ACKNOWLEDGE,
						...new ContractTerminationAcknowledgeEvent(
							user.id,
							claims.kind,
							kind,
							claims.requestedAt,
							acceptedAt.toISOString(),
							contractEnd.exportUntil.toISOString()
						),
					},
					`${CONTRACT_TERMINATION_EMAIL.ACKNOWLEDGED_NOTICE_KEY}/${user.id}/${claims.requestedAt}`
				);
				return recorded;
			}
		);
		if (created) await this.suspensions.suspendContractEnded(user.id);
		return this.outcome(manager, acceptance);
	}

	@OnAsyncEvent({ event: ContractTerminationEvents.ACKNOWLEDGE })
	@IsolatedEntityManagerContext()
	async handleAcknowledge(
		event: ContractTerminationAcknowledgeEvent
	): Promise<void> {
		const user = await this.entityManager.findOne(
			User,
			{ id: event.userId },
			{ fields: ['id', 'email'], disableIdentityMap: true }
		);
		if (user) await this.acknowledge(user, event);
	}

	private async outcome(
		manager: EntityManager,
		acceptance: LegalAcceptance
	): Promise<ContractTerminationDto> {
		const closure = await findAccountClosure(manager, acceptance.userId);
		const exportUntil =
			closure?.exportUntil ??
			addDays(
				acceptance.acceptedAt,
				this.config.getOrThrow('consumer').contractTerminationExportDays
			);
		return {
			kind: recordedKindOf(acceptance),
			confirmedAt: acceptance.acceptedAt.toISOString(),
			exportUntil: exportUntil.toISOString(),
		};
	}

	private async recordedKind(
		manager: EntityManager,
		userId: string,
		requested: ContractTerminationKind,
		now: Date
	): Promise<ContractTerminationKind> {
		if (requested !== ContractTerminationKind.WITHDRAWAL) return requested;
		const contractedAt = await firstTermsAcceptedAt(manager, userId);
		return contractedAt && now < addDays(contractedAt, WITHDRAWAL_PERIOD_DAYS)
			? ContractTerminationKind.WITHDRAWAL
			: ContractTerminationKind.CANCELLATION;
	}

	private async sendConfirmLink(
		user: Recipient,
		claims: ConfirmClaims
	): Promise<void> {
		const copy = CONTRACT_TERMINATION_COPY[claims.kind];
		const requestedAt = new Date(claims.requestedAt);
		const linkHours =
			this.config.getOrThrow('consumer').contractTerminationLinkHours;
		const token = this.tokens.sign(
			CONTRACT_TERMINATION.LINK_PURPOSE,
			claims,
			addSeconds(requestedAt, linkHours * SECONDS_PER_HOUR)
		);
		const query = new URLSearchParams({
			[CANCELLATION_TOKEN_PARAMETER]: token,
		});
		await this.email.sendNotice({
			category: EMAIL_CATEGORY.CONSUMER_CONTRACT,
			noticeId: confirmNoticeId(claims),
			recipient: user.email,
			subject: copy.confirmSubject,
			heading: copy.confirmSubject,
			paragraphs: [
				`We received a request for the ${copy.noun} of the Snapflow account ${user.email} on ${LEGAL_EMAIL_DATE_FORMAT.format(requestedAt)}.`,
				`Use the button within ${linkHours} hours to confirm it.`,
			],
			note: CONTRACT_TERMINATION_EMAIL.CONFIRM_NOTE,
			footerNote: ACCOUNT_NOTICE_FOOTER,
			action: {
				label: copy.confirmAction,
				url: `${this.config.getOrThrow('websiteUrl')}${CANCELLATION_PAGE_PATH}?${query}`,
			},
		});
	}

	private async acknowledge(
		user: Recipient,
		{
			requestedKind,
			kind,
			requestedAt,
			confirmedAt,
			exportUntil,
		}: ContractTerminationAcknowledgeEvent
	): Promise<void> {
		const copy = CONTRACT_TERMINATION_COPY[kind];
		await this.email.sendNotice({
			category: EMAIL_CATEGORY.CONSUMER_CONTRACT,
			noticeId: `${CONTRACT_TERMINATION_EMAIL.ACKNOWLEDGED_NOTICE_KEY}/${user.id}/${requestedAt}`,
			recipient: user.email,
			subject: copy.acknowledgedSubject,
			heading: copy.acknowledgedSubject,
			paragraphs: [
				`We received your ${copy.noun} for the Snapflow account ${user.email} on ${LEGAL_EMAIL_DATE_FORMAT.format(new Date(confirmedAt))}.`,
				...(kind === requestedKind
					? []
					: [CONTRACT_TERMINATION_EMAIL.WITHDRAWAL_PERIOD_PASSED]),
				'Compute in the organizations where you are the only owner is being stopped. Organizations with another owner keep running.',
				`You can sign in to export your data and withdraw your balance until ${LEGAL_EMAIL_DATE_FORMAT.format(new Date(exportUntil))}. After that, the organizations where you are the only owner are deleted with their data and resources, and the account is deleted once no balance or other money is left in it. Until then you can still sign in to withdraw your balance.`,
			],
			note: CONTRACT_TERMINATION_EMAIL.ACKNOWLEDGED_NOTE,
			footerNote: ACCOUNT_NOTICE_FOOTER,
			action: null,
		});
	}
}
