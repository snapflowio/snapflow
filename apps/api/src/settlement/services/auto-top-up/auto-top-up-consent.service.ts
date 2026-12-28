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
	BadRequestException,
	Injectable,
	NotFoundException,
} from '@nestjs/common';
import { LegalDocumentKind } from '@snapflow/legal';
import {
	AUTO_TOP_UP_CONSENT_TEXT,
	AUTO_TOP_UP_TURN_OFF_LINK,
} from '@snapflow/schemas/billing/constants/consumer-statements.constants';
import { type Address, getAddress } from 'viem';
import * as z from 'zod';
import { BillingErrorCode } from '../../../billing/enums/billing-error-code.enum';
import { receiptUsd } from '../../../billing/utils/reporting/billing-receipt.util';
import { IsolatedEntityManagerContext } from '../../../common/decorators/isolated-entity-manager-context.decorator';
import { OnAsyncEvent } from '../../../common/decorators/on-async-event.decorator';
import type { OrganizationAuthContext } from '../../../common/types/organization-auth-context.types';
import { apiError } from '../../../common/utils/error/api-error.util';
import { addDays } from '../../../common/utils/time.util';
import { TypedConfigService } from '../../../config/services/typed-config.service';
import { EMAIL_CATEGORY } from '../../../infra/email/constants/email.constants';
import { EmailService } from '../../../infra/email/services/email.service';
import { SignedLinkTokenService } from '../../../infra/encryption/services/signed-link-token.service';
import { LegalAcceptance } from '../../../legal/entities/legal-acceptance.entity';
import { LegalAcceptanceKind } from '../../../legal/enums/legal-acceptance-kind.enum';
import { LegalAcceptanceMethod } from '../../../legal/enums/legal-acceptance-method.enum';
import {
	type AcceptanceClient,
	LegalAcceptanceService,
} from '../../../legal/services/legal-acceptance.service';
import { enqueueRealtimeOutboxEvent } from '../../../notification/utils/realtime-outbox.util';
import {
	AUTO_TOP_UP_CONSENT_EMAIL,
	AUTO_TOP_UP_TURN_OFF_PURPOSE,
	AutoTopUpEvents,
} from '../../constants/auto-top-up.constants';
import type {
	AutoTopUpDto,
	AutoTopUpTurnOffResultDto,
	UpdateAutoTopUpDto,
} from '../../dto/auto-top-up/auto-top-up.dto';
import { evmAddress } from '../../dto/fields/evm.field';
import { AutoTopUpStatus } from '../../enums/auto-top-up/auto-top-up-status.enum';
import { AutoTopUpConsentConfirmationEvent } from '../../events/auto-top-up-consent-confirmation.event';
import { AutoTopUpService } from './auto-top-up.service';

const RUNNING_STATUSES: ReadonlySet<AutoTopUpStatus> = new Set([
	AutoTopUpStatus.ON,
	AutoTopUpStatus.FAILING,
]);

const turnOffClaimsSchema = z.object({
	organizationId: z.uuid(),
	payerAddress: evmAddress,
});

type TurnOffClaims = z.output<typeof turnOffClaimsSchema>;

function invalidLink(): NotFoundException {
	return new NotFoundException(
		apiError(
			BillingErrorCode.AUTO_TOP_UP_LINK_INVALID,
			'This turn-off link is invalid or has expired. Turn auto top-up off in the dashboard under Billing.'
		)
	);
}

function consentParagraphs(
	autoTopUp: AutoTopUpConsentConfirmationEvent['agreed'],
	state: string
): string[] {
	const terms = autoTopUp.terms;
	return [
		state,
		`You agreed: "${AUTO_TOP_UP_CONSENT_TEXT}"`,
		`Paying wallet: ${autoTopUp.payerAddress}.`,
		...(terms
			? [
					`Each top-up deposits at most ${receiptUsd(terms.amount)} USDC from the paying wallet, including a relay fee of at most ${receiptUsd(terms.maxRelayFee)} USDC.`,
					`Top-ups run at most ${terms.timesPerDay} times a day.`,
				]
			: []),
		...(autoTopUp.topsUpBelow
			? [
					`A top-up runs when the available balance falls below ${receiptUsd(autoTopUp.topsUpBelow)} USDC.`,
				]
			: []),
	];
}

@Injectable()
export class AutoTopUpConsentService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly autoTopUps: AutoTopUpService,
		private readonly acceptances: LegalAcceptanceService,
		private readonly tokens: SignedLinkTokenService,
		private readonly email: EmailService
	) {}

	async update(
		context: OrganizationAuthContext,
		payer: Address,
		input: UpdateAutoTopUpDto,
		client: AcceptanceClient
	): Promise<AutoTopUpDto> {
		const { organizationId, userId } = context;
		const payerAddress = getAddress(payer);
		const manager = this.entityManager.fork();
		await manager.transactional(async (transaction) => {
			const turningOn =
				!input.paused &&
				!RUNNING_STATUSES.has(
					await this.autoTopUps.status(
						transaction,
						organizationId,
						payerAddress
					)
				);
			if (turningOn && input.consent !== true) {
				throw new BadRequestException(
					apiError(
						BillingErrorCode.AUTO_TOP_UP_CONSENT_REQUIRED,
						'Agree to the auto top-up amount, threshold and interval before turning it on.'
					)
				);
			}
			await this.autoTopUps.store(
				transaction,
				organizationId,
				payerAddress,
				userId,
				input
			);
			if (turningOn)
				await this.recordConsent(transaction, context, payerAddress, client);
		});
		return this.autoTopUps.of(manager, organizationId, payerAddress);
	}

	async turnOff(token: string): Promise<AutoTopUpTurnOffResultDto> {
		const claims = this.tokens.verify(
			AUTO_TOP_UP_TURN_OFF_PURPOSE,
			token,
			turnOffClaimsSchema,
			new Date()
		);
		if (!claims) throw invalidLink();
		const pausedAt = await this.autoTopUps.pause(
			claims.organizationId,
			claims.payerAddress
		);
		if (!pausedAt) throw invalidLink();
		return {
			payerAddress: getAddress(claims.payerAddress),
			pausedAt: pausedAt.toISOString(),
		};
	}

	@OnAsyncEvent({ event: AutoTopUpEvents.CONFIRM_CONSENT })
	@IsolatedEntityManagerContext()
	async handleConsentRecorded({
		acceptanceId,
		organizationId,
		recipient,
		agreed,
	}: AutoTopUpConsentConfirmationEvent): Promise<void> {
		const acceptance = await this.entityManager.findOne(
			LegalAcceptance,
			{ id: acceptanceId },
			{ disableIdentityMap: true }
		);
		if (!acceptance) return;
		const payerAddress = getAddress(agreed.payerAddress);
		const copy =
			AUTO_TOP_UP_CONSENT_EMAIL.BY_STATUS[
				await this.autoTopUps.status(
					this.entityManager,
					organizationId,
					payerAddress
				)
			];
		await this.email.sendNotice({
			category: EMAIL_CATEGORY.BILLING_NOTICE,
			noticeId: `${AUTO_TOP_UP_CONSENT_EMAIL.NOTICE_KEY}/${acceptance.id}`,
			recipient,
			subject: copy.subject,
			heading: copy.heading,
			paragraphs: consentParagraphs(agreed, copy.state),
			note: AUTO_TOP_UP_CONSENT_EMAIL.NOTE,
			action: {
				label: AUTO_TOP_UP_CONSENT_EMAIL.ACTION_LABEL,
				url: this.turnOffUrl(
					{ organizationId, payerAddress },
					acceptance.acceptedAt
				),
			},
		});
	}

	private async recordConsent(
		transaction: EntityManager,
		{ organizationId, userId, email }: OrganizationAuthContext,
		payerAddress: Address,
		client: AcceptanceClient
	): Promise<void> {
		const acceptance = await this.acceptances.record(
			{
				userId,
				organizationId,
				kind: LegalAcceptanceKind.AUTO_TOP_UP_CONSENT,
				document: LegalDocumentKind.TERMS,
				method: LegalAcceptanceMethod.AUTO_TOP_UP_SETUP,
				client,
			},
			transaction
		);
		const { terms, topsUpBelow } = await this.autoTopUps.of(
			transaction,
			organizationId,
			payerAddress
		);
		await enqueueRealtimeOutboxEvent(
			transaction,
			{
				topic: AutoTopUpEvents.CONFIRM_CONSENT,
				...new AutoTopUpConsentConfirmationEvent(
					acceptance.id,
					organizationId,
					email,
					{ payerAddress, terms, topsUpBelow }
				),
			},
			`${AutoTopUpEvents.CONFIRM_CONSENT}:${acceptance.id}`
		);
	}

	private turnOffUrl(claims: TurnOffClaims, consentedAt: Date): string {
		const { autoTopUpTurnOffLinkDays } = this.config.getOrThrow('consumer');
		const token = this.tokens.sign(
			AUTO_TOP_UP_TURN_OFF_PURPOSE,
			claims,
			addDays(consentedAt, autoTopUpTurnOffLinkDays)
		);
		const query = new URLSearchParams({
			[AUTO_TOP_UP_TURN_OFF_LINK.TOKEN_PARAMETER]: token,
		});
		return `${this.config.getOrThrow('dashboardUrl')}/${AUTO_TOP_UP_TURN_OFF_LINK.DASHBOARD_PATH}?${query}`;
	}
}
