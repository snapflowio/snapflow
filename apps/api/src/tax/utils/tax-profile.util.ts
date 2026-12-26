/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { createHash } from 'node:crypto';
import type { RequiredEntityData } from '@mikro-orm/core';
import {
	TAX_PROFILE_LIMITS,
	TIN_PATTERN,
} from '@snapflow/schemas/marketplace/constants/tax-profile.constants';
import { TaxFormKind } from '@snapflow/schemas/marketplace/enums/tax-form-kind.enum';
import { TinType } from '@snapflow/schemas/marketplace/enums/tin-type.enum';
import { TIN_REVEAL } from '../constants/tax.constants';
import {
	TAX_FORM_DEFINITIONS,
	type TaxFormDefinition,
} from '../constants/tax-form.constants';
import type { HostTaxProfileSubmissionDto } from '../dto/host-tax-profile.dto';
import type { HostTaxForm } from '../entities/host-tax-form.entity';
import { formExpiry } from './tax-gate.util';

const DIGEST_ALGORITHM = 'sha256';
const DIGEST_ENCODING = 'hex';
const LINE_BREAK = '\n';
const UNICODE_COMPATIBILITY_FORM = 'NFKC';
const TIN_PUNCTUATION = /[^\p{L}\p{N}]/gu;

export interface SubmittedTin {
	type: TinType;
	value: string;
}

export interface StoredTin {
	type: TinType;
	ciphertext: string;
	fingerprint: string;
	last4: string;
}

export interface TaxSignature {
	signedAt: Date;
	ipAddress: string | null;
}

export function certificationVersion(definition: TaxFormDefinition): string {
	return createHash(DIGEST_ALGORITHM)
		.update(
			[
				definition.revision,
				...definition.certification,
				definition.capacityStatement ?? '',
			].join(LINE_BREAK)
		)
		.digest(DIGEST_ENCODING);
}

export function submittedTin(
	input: HostTaxProfileSubmissionDto
): SubmittedTin | null {
	switch (input.formKind) {
		case TaxFormKind.W9:
			return {
				type: input.tinType,
				value: input.tin.replace(TIN_PATTERN.SEPARATORS, ''),
			};
		case TaxFormKind.W8BEN:
		case TaxFormKind.W8BENE:
			return input.foreignTin
				? { type: TinType.FOREIGN, value: input.foreignTin }
				: null;
	}
}

export function normalizedTin(value: string): string {
	return value
		.normalize(UNICODE_COMPATIBILITY_FORM)
		.replace(TIN_PUNCTUATION, '')
		.toUpperCase();
}

export function tinTail(value: string): string {
	return value.slice(
		value.length >= TIN_REVEAL.FULL_MINIMUM_LENGTH
			? -TAX_PROFILE_LIMITS.TIN_LAST_DIGITS
			: -TIN_REVEAL.SHORT_CHARACTERS
	);
}

type KindFields = Pick<HostTaxForm, 'usPerson'> &
	Partial<
		Pick<
			HostTaxForm,
			| 'businessName'
			| 'federalTaxClassification'
			| 'citizenshipCountry'
			| 'entityCountry'
			| 'foreignTinNotRequired'
			| 'dateOfBirth'
		>
	>;

function kindFields(input: HostTaxProfileSubmissionDto): KindFields {
	switch (input.formKind) {
		case TaxFormKind.W9:
			return {
				usPerson: true,
				businessName: input.businessName ?? null,
				federalTaxClassification: input.classification,
			};
		case TaxFormKind.W8BEN:
			return {
				usPerson: false,
				citizenshipCountry: input.citizenshipCountry,
				foreignTinNotRequired: input.foreignTinNotRequired,
				dateOfBirth: input.foreignTin ? null : (input.dateOfBirth ?? null),
			};
		case TaxFormKind.W8BENE:
			return {
				usPerson: false,
				entityCountry: input.entityCountry,
				federalTaxClassification: input.classification,
				foreignTinNotRequired: input.foreignTinNotRequired,
			};
	}
}

export function declaredResidenceCountries(
	input: HostTaxProfileSubmissionDto
): string[] {
	return input.formKind === TaxFormKind.W8BENE
		? [input.country, input.entityCountry]
		: [input.country];
}

export function signedTaxForm(
	organizationId: string,
	input: HostTaxProfileSubmissionDto,
	tin: StoredTin | null,
	signature: TaxSignature
): RequiredEntityData<HostTaxForm> {
	const definition = TAX_FORM_DEFINITIONS[input.formKind];
	return {
		organizationId,
		formKind: input.formKind,
		legalName: input.legalName,
		addressLine1: input.addressLine1,
		addressLine2: input.addressLine2 ?? null,
		city: input.city,
		region: input.region ?? null,
		postalCode: input.postalCode ?? null,
		country: input.country,
		tinType: tin?.type ?? TinType.NONE,
		tinCiphertext: tin?.ciphertext ?? null,
		tinFingerprint: tin?.fingerprint ?? null,
		tinLast4: tin?.last4 ?? null,
		signerName: input.signerName,
		signerCapacity: input.signerCapacity ?? null,
		signedAt: signature.signedAt,
		signatureIp: signature.ipAddress,
		perjuryCertificationVersion: certificationVersion(definition),
		electronicDeliveryConsentAt: input.electronicDeliveryConsent
			? signature.signedAt
			: null,
		formRevision: definition.revision,
		expiresAt: formExpiry(input.formKind, signature.signedAt),
		...kindFields(input),
	};
}
