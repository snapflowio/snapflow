/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ForbiddenException } from '@nestjs/common';
import { LegalDocumentKind } from '@snapflow/legal';
import {
	AUTH_CREDENTIAL_TYPES,
	type AuthCredential,
	isImpersonatedSession,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { LegalErrorCode } from '../enums/legal-error-code.enum';
import { coversVersion, currentLegalVersion } from './legal-version.util';

export type TermsActor = Pick<
	OrganizationAuthContext,
	'acceptedTermsVersion' | 'credential'
>;

function currentTermsVersion(): string {
	return currentLegalVersion(LegalDocumentKind.TERMS, new Date());
}

export function hasAcceptedTerms(actor: TermsActor): boolean {
	return (
		coversVersion(actor.acceptedTermsVersion, currentTermsVersion()) ||
		isImpersonatedSession(actor.credential)
	);
}

export function termsAcceptanceRequired(
	credential: AuthCredential
): ForbiddenException {
	const subject =
		credential.type === AUTH_CREDENTIAL_TYPES.API_KEY
			? 'The user who created this API key has'
			: 'You have';
	return new ForbiddenException(
		apiError(
			LegalErrorCode.TERMS_ACCEPTANCE_REQUIRED,
			`${subject} not accepted the current Terms of Service (version ${currentTermsVersion()}). Reading, stopping and deleting resources and withdrawing funds still work; sign in to the Snapflow dashboard and accept them to make other changes.`
		)
	);
}
