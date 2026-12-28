/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { LockMode } from '@mikro-orm/core';
import { EntityManager } from '@mikro-orm/postgresql';
import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	Injectable,
	Logger,
	NotFoundException,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { CustomerType } from '@snapflow/schemas/billing/constants/customer-type.constants';
import { OrganizationAccessService } from '../../auth/services/organization-access.service';
import {
	AUTH_CREDENTIAL_TYPES,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { scopedAbortSignal } from '../../common/utils/concurrency/abort-scope.util';
import { apiError } from '../../common/utils/error/api-error.util';
import { databaseNow } from '../../infra/database/utils/database-time.util';
import { DeclaredCountryService } from '../../location/services/declared-country.service';
import { GeoIpService } from '../../location/services/geo-ip.service';
import { enqueueFundingNotice } from '../../notification/utils/notice-outbox.util';
import {
	BILLING_PROFILE_SAVE_ATTEMPTS,
	BILLING_TAX_EVIDENCE_HISTORY_LIMIT,
	VAT_ID_RETRY,
} from '../constants/billing-profile.constants';
import { BillingProfileEvents } from '../constants/billing-profile-events.constants';
import { BillingReceiptErrorCode } from '../constants/billing-receipt.constants';
import { FundingNoticeKind } from '../constants/funding.constants';
import type {
	BillingProfileDto,
	BillingReceiptBillToDto,
	BillingTaxEvidenceDto,
	UpdateBillingProfileDto,
} from '../dto/billing-profile.dto';
import { BillingProfile } from '../entities/billing-profile.entity';
import type { BillingTaxEvidence } from '../entities/billing-tax-evidence.entity';
import { BILLING_TAX_FACT_COLUMNS } from '../entities/billing-tax-evidence.triggers';
import { BillingErrorCode } from '../enums/billing-error-code.enum';
import { CountryEvidence } from '../enums/country-evidence.enum';
import { BillingProfileUpdatedEvent } from '../events/billing-profile-updated.event';
import { FundingNoticeEvent } from '../events/funding-notice.event';
import {
	dueVatIdProfiles,
	taxEvidenceHistory,
} from '../queries/billing-profile.query';
import {
	maskTaxId,
	toBillingProfileDto,
	toBillingReceiptBillToDto,
	toBillingTaxEvidenceDto,
} from '../utils/billing-profile/billing-profile-dto.util';
import { needsVatIdCheck } from '../utils/billing-profile/consumption-tax.util';
import {
	countryEvidenceOf,
	supersedesCountryEvidence,
} from '../utils/billing-profile/country-evidence.util';
import { BillingTaxIdCipher } from './billing-tax-id-cipher.service';
import {
	VatIdCheck,
	type VatIdCheckResult,
	VatIdValidationService,
} from './vat-id-validation.service';

const BILLING_MANAGE = { billing: ['manage'] } as const;

type VatIdValidation = Pick<
	BillingProfile,
	| 'vatIdValidatedAt'
	| 'vatIdValidationName'
	| 'vatIdConfirmedAt'
	| 'vatIdCheckedAt'
	| 'vatIdRejectedAt'
>;

const UNCHECKED: VatIdValidation = {
	vatIdValidatedAt: null,
	vatIdValidationName: null,
	vatIdConfirmedAt: null,
	vatIdCheckedAt: null,
	vatIdRejectedAt: null,
};

const TAX_STATE_COLUMNS = [
	...BILLING_TAX_FACT_COLUMNS,
	'vatIdCheckedAt',
] as const;

function comparable(value: string | Date | null): string | number | null {
	return value instanceof Date ? value.getTime() : value;
}

function sameTaxState(
	left: BillingProfile | null,
	right: BillingProfile | null
): boolean {
	if (left === null || right === null) return left === right;
	return TAX_STATE_COLUMNS.every(
		(column) => comparable(left[column]) === comparable(right[column])
	);
}

interface Declaration {
	declaredCountry: string;
	ipCountryAtDeclaration: string | null;
	ipRegionAtDeclaration: string | null;
	declaredAt: Date;
}

function assertTypeRules(input: UpdateBillingProfileDto): void {
	if (input.customerType === CustomerType.BUSINESS && !input.legalName) {
		throw new BadRequestException(
			apiError(
				BillingErrorCode.LEGAL_NAME_REQUIRED,
				'A business needs its legal name on the billing details'
			)
		);
	}
	if (input.customerType === CustomerType.CONSUMER && input.taxId) {
		throw new BadRequestException(
			apiError(
				BillingErrorCode.TAX_ID_BUSINESS_ONLY,
				'Only a business can add a tax ID; choose Business or remove the tax ID'
			)
		);
	}
}

function assertDeclarationKept(
	existing: BillingProfile | null,
	input: UpdateBillingProfileDto
): void {
	if (
		existing?.customerType === input.customerType &&
		existing.country === input.country
	) {
		return;
	}
	throw new ForbiddenException(
		apiError(
			BillingErrorCode.DECLARATION_SESSION_REQUIRED,
			'Choose who pays and the country in the dashboard while signed in; an API key can change the name, the address and the tax ID'
		)
	);
}

@Injectable()
export class BillingProfileService {
	private readonly logger = new Logger(BillingProfileService.name);

	constructor(
		private readonly entityManager: EntityManager,
		private readonly cipher: BillingTaxIdCipher,
		private readonly vatIds: VatIdValidationService,
		private readonly geoIp: GeoIpService,
		private readonly declaredCountries: DeclaredCountryService,
		private readonly organizationAccess: OrganizationAccessService,
		private readonly events: EventEmitter2
	) {}

	async get(context: OrganizationAuthContext): Promise<BillingProfileDto> {
		const profile = await this.entityManager.fork().findOne(BillingProfile, {
			organizationId: context.organizationId,
		});
		if (!profile) {
			throw new NotFoundException({
				code: BillingReceiptErrorCode.PROFILE_NOT_FOUND,
				message: 'The organization has no billing details yet',
			});
		}
		return this.present(context, profile);
	}

	async history(
		context: OrganizationAuthContext
	): Promise<BillingTaxEvidenceDto[]> {
		const history = await taxEvidenceHistory(
			this.entityManager.fork(),
			context.organizationId,
			BILLING_TAX_EVIDENCE_HISTORY_LIMIT
		);
		const full = await this.managesBilling(context);
		return history.map((evidence) =>
			toBillingTaxEvidenceDto(
				evidence,
				this.visibleTaxId(this.cipher.open(evidence), full)
			)
		);
	}

	async update(
		context: OrganizationAuthContext,
		input: UpdateBillingProfileDto,
		ipAddress: string | null
	): Promise<BillingProfileDto> {
		assertTypeRules(input);
		const { organizationId } = context;
		await this.declaredCountries.refuseSanctioned(context, [input.country]);
		const inPerson = context.credential.type === AUTH_CREDENTIAL_TYPES.SESSION;
		for (
			let attempt = 0;
			attempt < BILLING_PROFILE_SAVE_ATTEMPTS;
			attempt += 1
		) {
			const profile = await this.save(
				organizationId,
				input,
				inPerson ? ipAddress : null,
				inPerson
			);
			if (!profile) continue;
			await this.events.emitAsync(
				BillingProfileEvents.UPDATED,
				new BillingProfileUpdatedEvent(organizationId)
			);
			if (countryEvidenceOf(profile) === CountryEvidence.CONFLICTING) {
				this.logger.warn(
					`Organization ${organizationId} declared billing country ${profile.country} from an IP address in ${profile.ipCountryAtDeclaration}; VAT follows either country and both are screened`
				);
			}
			return this.present(context, profile);
		}
		throw new ConflictException(
			apiError(
				BillingErrorCode.PROFILE_CHANGED,
				'The billing details were changed at the same time; check them and save again'
			)
		);
	}

	billTo(
		profile: BillingProfile,
		reverseCharge: boolean,
		confirmedVatId: BillingTaxEvidence | null
	): BillingReceiptBillToDto {
		return toBillingReceiptBillToDto(
			profile,
			this.cipher.open(
				reverseCharge && confirmedVatId ? confirmedVatId : profile
			),
			reverseCharge
		);
	}

	async checkDueVatIds(): Promise<void> {
		const manager = this.entityManager.fork();
		const now = await databaseNow(manager);
		const profiles = await dueVatIdProfiles(
			manager,
			now,
			VAT_ID_RETRY.BATCH_SIZE,
			this.vatIds.ukRegisterAvailable()
		);
		let failed = 0;
		for (const profile of profiles) {
			scopedAbortSignal()?.throwIfAborted();
			try {
				await this.recordVatIdCheck(profile, await this.checkStored(profile));
			} catch (error) {
				failed += 1;
				this.logger.error(
					`Checking the stored VAT number of organization ${profile.organizationId} failed`,
					error
				);
				await this.recordVatIdCheck(profile, {
					outcome: VatIdCheck.UNAVAILABLE,
				});
			}
		}
		if (failed > 0) {
			throw new Error(
				`${failed} stored VAT numbers could not be checked; they are retried after the other due numbers`
			);
		}
	}

	private async checkStored(
		profile: BillingProfile
	): Promise<VatIdCheckResult> {
		const taxId = this.cipher.open(profile);
		return taxId === null
			? { outcome: VatIdCheck.UNAVAILABLE }
			: this.vatIds.check(profile.country, taxId);
	}

	private recordVatIdCheck(
		checked: BillingProfile,
		result: VatIdCheckResult
	): Promise<void> {
		return this.entityManager.fork().transactional(async (manager) => {
			const profile = await manager.findOne(
				BillingProfile,
				{
					organizationId: checked.organizationId,
					country: checked.country,
					taxIdCiphertext: checked.taxIdCiphertext,
				},
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!profile) return;
			const checkedAt = await databaseNow(manager);
			profile.vatIdCheckedAt = checkedAt;
			if (result.outcome === VatIdCheck.VALID) {
				profile.vatIdValidatedAt ??= checkedAt;
				profile.vatIdConfirmedAt = checkedAt;
				profile.vatIdValidationName = result.name;
			}
			if (result.outcome === VatIdCheck.INVALID) {
				profile.vatIdValidatedAt = null;
				profile.vatIdConfirmedAt = null;
				profile.vatIdValidationName = null;
				profile.vatIdRejectedAt = checkedAt;
				await enqueueFundingNotice(
					manager,
					new FundingNoticeEvent(
						profile.organizationId,
						`vat-number-rejected:${profile.organizationId}:${checkedAt.getTime()}`,
						{
							kind: FundingNoticeKind.VAT_NUMBER_REJECTED,
							country: profile.country,
						},
						checkedAt
					)
				);
				this.logger.warn(
					`The VAT number register rejected the stored VAT number of organization ${profile.organizationId}; VAT is charged and the number is not checked again until the billing details are saved`
				);
			}
		});
	}

	private async save(
		organizationId: string,
		input: UpdateBillingProfileDto,
		ipAddress: string | null,
		inPerson: boolean
	): Promise<BillingProfile | null> {
		const read = await this.entityManager
			.fork()
			.findOne(BillingProfile, { organizationId });
		if (!inPerson) assertDeclarationKept(read, input);
		const taxId = input.taxId ?? null;
		const sameTaxId =
			read !== null && this.cipher.open(read) === taxId ? read : null;
		const validationAt = await this.validation(
			read,
			input,
			taxId,
			sameTaxId !== null
		);
		return this.entityManager.fork().transactional(async (manager) => {
			const current = await manager.findOne(
				BillingProfile,
				{ organizationId },
				{ lockMode: LockMode.PESSIMISTIC_WRITE }
			);
			if (!sameTaxState(read, current)) return null;
			const now = await databaseNow(manager);
			await manager.upsert(
				BillingProfile,
				{
					organizationId,
					customerType: input.customerType,
					legalName: input.legalName ?? null,
					addressLine1: input.addressLine1 ?? null,
					addressLine2: input.addressLine2 ?? null,
					city: input.city ?? null,
					region: input.region ?? null,
					postalCode: input.postalCode ?? null,
					country: input.country,
					taxIdCiphertext: sameTaxId
						? sameTaxId.taxIdCiphertext
						: this.cipher.seal(organizationId, taxId),
					...validationAt(now),
					...this.declaration(current, input, ipAddress, now),
					updatedAt: now,
				},
				{ onConflictFields: ['organizationId'] }
			);
			await manager.flush();
			return manager.findOneOrFail(BillingProfile, { organizationId });
		});
	}

	private managesBilling(context: OrganizationAuthContext): Promise<boolean> {
		return this.organizationAccess.grantsAllToContext(context, BILLING_MANAGE);
	}

	private visibleTaxId(taxId: string | null, full: boolean): string | null {
		return taxId === null || full ? taxId : maskTaxId(taxId);
	}

	private async present(
		context: OrganizationAuthContext,
		profile: BillingProfile
	): Promise<BillingProfileDto> {
		const taxId = this.cipher.open(profile);
		return toBillingProfileDto(
			profile,
			this.visibleTaxId(
				taxId,
				taxId === null || (await this.managesBilling(context))
			),
			new Date()
		);
	}

	private async validation(
		existing: BillingProfile | null,
		input: UpdateBillingProfileDto,
		taxId: string | null,
		sameTaxId: boolean
	): Promise<(now: Date) => VatIdValidation> {
		const candidate = {
			customerType: input.customerType,
			country: input.country,
			taxIdCiphertext: taxId,
		};
		if (!(taxId && needsVatIdCheck(candidate))) return () => UNCHECKED;
		if (
			existing?.vatIdValidatedAt &&
			existing.country === input.country &&
			sameTaxId
		) {
			const kept: VatIdValidation = {
				vatIdValidatedAt: existing.vatIdValidatedAt,
				vatIdValidationName: existing.vatIdValidationName,
				vatIdConfirmedAt: existing.vatIdConfirmedAt,
				vatIdCheckedAt: existing.vatIdCheckedAt,
				vatIdRejectedAt: null,
			};
			return () => kept;
		}
		const result = await this.vatIds.check(input.country, taxId);
		if (result.outcome === VatIdCheck.INVALID) {
			throw new BadRequestException(
				apiError(
					BillingErrorCode.VAT_ID_INVALID,
					'This VAT number is not registered for the chosen country; check the number or remove it'
				)
			);
		}
		if (result.outcome !== VatIdCheck.VALID) return () => UNCHECKED;
		return (now) => ({
			vatIdValidatedAt: now,
			vatIdValidationName: result.name,
			vatIdConfirmedAt: now,
			vatIdCheckedAt: now,
			vatIdRejectedAt: null,
		});
	}

	private declaration(
		existing: BillingProfile | null,
		input: UpdateBillingProfileDto,
		ipAddress: string | null,
		now: Date
	): Declaration {
		const location = this.geoIp.locate(ipAddress ?? undefined);
		if (
			existing &&
			existing.customerType === input.customerType &&
			existing.country === input.country &&
			!supersedesCountryEvidence(existing, location?.country ?? null)
		) {
			return {
				declaredCountry: existing.declaredCountry,
				ipCountryAtDeclaration: existing.ipCountryAtDeclaration,
				ipRegionAtDeclaration: existing.ipRegionAtDeclaration,
				declaredAt: existing.declaredAt,
			};
		}
		return {
			declaredCountry: input.country,
			ipCountryAtDeclaration: location?.country ?? null,
			ipRegionAtDeclaration: location?.region ?? null,
			declaredAt: now,
		};
	}
}
