/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	ConflictException,
	ForbiddenException,
	NotFoundException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { SupportAccessErrorCode } from '../enums/support-access-error-code.enum';

export const SUPPORT_ACCESS_ERRORS = {
	notFound: () =>
		new NotFoundException(
			apiError(
				SupportAccessErrorCode.GRANT_NOT_FOUND,
				'Support access grant not found'
			)
		),
	ownerRequired: () =>
		new ForbiddenException(
			apiError(
				SupportAccessErrorCode.OWNER_REQUIRED,
				'Only an owner of this organization can open or revoke support access.'
			)
		),
	staffSession: () =>
		new ForbiddenException(
			apiError(
				SupportAccessErrorCode.STAFF_SESSION,
				'Support access cannot be granted or revoked while Snapflow staff act as this user.'
			)
		),
	selfApproval: () =>
		new ForbiddenException(
			apiError(
				SupportAccessErrorCode.SELF_APPROVAL,
				'A second admin must approve emergency access. Ask another admin to approve this request.'
			)
		),
	notPending: () =>
		new ConflictException(
			apiError(
				SupportAccessErrorCode.NOT_PENDING,
				'This emergency request is no longer waiting for approval. It was approved, revoked or it expired.'
			)
		),
	notActive: () =>
		new BadRequestException(
			apiError(
				SupportAccessErrorCode.NOT_ACTIVE,
				'This support access grant already ended.'
			)
		),
} as const;
