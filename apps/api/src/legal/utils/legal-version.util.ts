/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { currentLegalDocument, type LegalDocumentKind } from '@snapflow/legal';
import {
	type AuthCredential,
	isImpersonatedSession,
} from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { LegalErrorCode } from '../enums/legal-error-code.enum';

export function currentLegalVersion(
	kind: LegalDocumentKind,
	now: Date
): string {
	return currentLegalDocument(kind, now).metadata.version;
}

export function coversVersion(
	accepted: string | null | undefined,
	required: string
): boolean {
	return accepted !== null && accepted !== undefined && accepted >= required;
}

export function legalVersionNotOffered(version: string): BadRequestException {
	return new BadRequestException(
		apiError(
			LegalErrorCode.LEGAL_DOCUMENT_VERSION_NOT_OFFERED,
			`Version ${version} is neither the current nor the upcoming one; reload the page and accept the version shown`
		)
	);
}

export function legalAcceptanceOrganizationInvalid(
	message: string
): BadRequestException {
	return new BadRequestException(
		apiError(LegalErrorCode.LEGAL_ACCEPTANCE_ORGANIZATION_INVALID, message)
	);
}

export function assertAcceptedBySelf(credential: AuthCredential): void {
	if (!isImpersonatedSession(credential)) return;
	throw new ForbiddenException(
		apiError(
			LegalErrorCode.TERMS_ACCEPTANCE_IMPERSONATED,
			'Legal documents can only be accepted by the user themselves, not while an administrator impersonates them'
		)
	);
}
