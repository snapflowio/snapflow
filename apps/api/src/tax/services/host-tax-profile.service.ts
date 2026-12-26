/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import { Injectable, NotFoundException } from '@nestjs/common';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { toIsoStringOrNull } from '../../common/utils/time.util';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { DeclaredCountryService } from '../../location/services/declared-country.service';
import { SanctionsCaseSide } from '../../settlement/enums/sanctions/sanctions-case-side.enum';
import { SanctionsSubjectKind } from '../../settlement/enums/sanctions/sanctions-subject-kind.enum';
import { SanctionsSubjectService } from '../../settlement/services/sanctions/sanctions-subject.service';
import { TaxErrorCode } from '../constants/tax.constants';
import {
	BACKUP_WITHHOLDING_NOTE,
	ELECTRONIC_DELIVERY_DISCLOSURE,
	TAX_FORM_DEFINITIONS,
} from '../constants/tax-form.constants';
import type {
	HostTaxProfileDto,
	HostTaxProfileSubmissionDto,
	TaxFormHistoryDto,
} from '../dto/host-tax-profile.dto';
import { HostTaxForm } from '../entities/host-tax-form.entity';
import { HostTaxProfile } from '../entities/host-tax-profile.entity';
import { TaxFormNoticeReason } from '../enums/tax-form-notice-reason.enum';
import { TaxProfileStatus } from '../enums/tax-profile-status.enum';
import {
	currentTaxForm,
	invalidateCurrentTaxForm,
	taxForms,
} from '../queries/tax-form.query';
import {
	markTaxFormInvalid,
	markTaxFormSubmitted,
} from '../queries/tax-profile.query';
import {
	CaptureScope,
	captureTaxYearForms,
	recipientCopyYears,
} from '../queries/tax-return.query';
import { taxStandings } from '../queries/tax-year.query';
import { renderTaxDocumentPdf } from '../templates/tax-form-document';
import type { TaxDocumentFile } from '../types/tax-document.types';
import { signedFormContent } from '../utils/tax-document.util';
import { taxFormRequired, utcYear } from '../utils/tax-gate.util';
import { enqueueTaxFormNotice } from '../utils/tax-notice.util';
import {
	declaredResidenceCountries,
	type StoredTin,
	type SubmittedTin,
	signedTaxForm,
	submittedTin,
	tinTail,
} from '../utils/tax-profile.util';
import { lockTaxYear, settleReportable } from '../utils/tax-reportable.util';
import { TinEncryptionService } from './tin-encryption.service';

const SIGNED_FORM_FILENAME = 'tax-form.pdf';

export interface TaxSignatureContext {
	ipAddress: string | null;
}

@Injectable()
export class HostTaxProfileService {
	constructor(
		private readonly entityManager: EntityManager,
		private readonly config: TypedConfigService,
		private readonly tins: TinEncryptionService,
		private readonly sanctionsSubjects: SanctionsSubjectService,
		private readonly declaredCountries: DeclaredCountryService
	) {}

	async get(organizationId: string): Promise<HostTaxProfileDto> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const year = utcYear(now);
		const [profile, form, [standing], years] = await Promise.all([
			manager.findOne(HostTaxProfile, { organizationId }),
			currentTaxForm(manager, organizationId),
			taxStandings(manager, [organizationId], year),
			recipientCopyYears(manager, organizationId),
		]);
		return {
			status: profile?.status ?? TaxProfileStatus.NONE,
			formRequired: standing ? taxFormRequired(standing, now) : false,
			formKind: form?.formKind ?? null,
			usPerson: form?.usPerson ?? null,
			legalName: form?.legalName ?? null,
			country: form?.country ?? null,
			tinType: form?.tinType ?? null,
			tinLast4: form?.tinLast4 ?? null,
			signedAt: toIsoStringOrNull(form?.signedAt ?? null),
			expiresAt: toIsoStringOrNull(form?.expiresAt ?? null),
			requestedAt: toIsoStringOrNull(profile?.requestedAt ?? null),
			forms: Object.values(TAX_FORM_DEFINITIONS).map((definition) => ({
				...definition,
				certification: [...definition.certification],
			})),
			electronicDeliveryDisclosure: [...ELECTRONIC_DELIVERY_DISCLOSURE],
			backupWithholdingNote: BACKUP_WITHHOLDING_NOTE,
			recipientCopyYears: years,
		};
	}

	async history(organizationId: string): Promise<TaxFormHistoryDto> {
		const forms = await taxForms(this.entityManager.fork(), organizationId);
		return {
			forms: forms.map((form, index) => ({
				id: form.id,
				current: index === 0,
				formKind: form.formKind,
				usPerson: form.usPerson,
				legalName: form.legalName,
				country: form.country,
				tinType: form.tinType,
				tinLast4: form.tinLast4,
				signerName: form.signerName,
				signedAt: form.signedAt.toISOString(),
				expiresAt: toIsoStringOrNull(form.expiresAt),
				invalidatedAt: toIsoStringOrNull(form.invalidatedAt),
				electronicDelivery: form.electronicDeliveryConsentAt !== null,
			})),
		};
	}

	async submit(
		context: OrganizationAuthContext,
		input: HostTaxProfileSubmissionDto,
		signature: TaxSignatureContext
	): Promise<HostTaxProfileDto> {
		const { organizationId } = context;
		await this.declaredCountries.refuseSanctioned(
			context,
			declaredResidenceCountries(input)
		);
		const manager = this.entityManager.fork();
		const tin = submittedTin(input);
		const stored = tin ? await this.storedTin(tin) : null;
		await manager.transactional(async (transaction) => {
			const year = utcYear(await databaseNow(transaction));
			await lockTaxYear(transaction, year - 1);
			await markTaxFormSubmitted(transaction, organizationId);
			const now = await databaseNow(transaction);
			const form = transaction.create(
				HostTaxForm,
				signedTaxForm(organizationId, input, stored, {
					signedAt: now,
					ipAddress: signature.ipAddress,
				})
			);
			await transaction.flush();
			await this.sanctionsSubjects.observeIn(transaction, {
				kind: SanctionsSubjectKind.HOST_TAX_PROFILE,
				reference: organizationId,
				organizationId,
				side: SanctionsCaseSide.HOST,
				names: [form.legalName, form.businessName, form.signerName].flatMap(
					(name) => name ?? []
				),
				countries: [
					form.country,
					form.citizenshipCountry,
					form.entityCountry,
				].flatMap((country) => country ?? []),
			});
			await captureTaxYearForms(
				transaction,
				{ year, organizationId },
				CaptureScope.UNFILED
			);
			const pastYear = { year: year - 1, organizationId };
			await captureTaxYearForms(
				transaction,
				pastYear,
				CaptureScope.PAST_UNFILED
			);
			await settleReportable(transaction, pastYear, now);
		});
		return this.get(organizationId);
	}

	private async storedTin(tin: SubmittedTin): Promise<StoredTin> {
		const [ciphertext, fingerprint] = await Promise.all([
			this.tins.encrypt(tin.value),
			this.tins.fingerprint(tin.value),
		]);
		return {
			type: tin.type,
			ciphertext,
			fingerprint,
			last4: tinTail(tin.value),
		};
	}

	async signedForm(
		organizationId: string,
		formId?: string
	): Promise<TaxDocumentFile> {
		const manager = this.entityManager.fork();
		const form =
			formId === undefined
				? await currentTaxForm(manager, organizationId)
				: await manager.findOne(HostTaxForm, { id: formId, organizationId });
		if (!form) {
			throw new NotFoundException({
				code: TaxErrorCode.NOT_SIGNED,
				message: 'No signed tax form is on file',
			});
		}
		const requester = this.config.get('legalEntity').name ?? '';
		return {
			body: await renderTaxDocumentPdf(
				signedFormContent(form, requester, await databaseNow(manager))
			),
			filename: SIGNED_FORM_FILENAME,
		};
	}

	async invalidate(organizationId: string): Promise<void> {
		const manager = this.entityManager.fork();
		await manager.transactional(async (transaction) => {
			const submitted = await markTaxFormInvalid(transaction, organizationId);
			const now = await databaseNow(transaction);
			const formId = submitted
				? await invalidateCurrentTaxForm(transaction, organizationId, now)
				: null;
			if (formId === null) {
				throw new NotFoundException({
					code: TaxErrorCode.PROFILE_NOT_FOUND,
					message: 'The organization has no submitted tax form',
				});
			}
			await captureTaxYearForms(
				transaction,
				{ year: utcYear(now), organizationId },
				CaptureScope.UNFILED
			);
			await enqueueTaxFormNotice(
				transaction,
				organizationId,
				TaxFormNoticeReason.INVALID,
				utcYear(now),
				now,
				formId
			);
		});
	}
}
