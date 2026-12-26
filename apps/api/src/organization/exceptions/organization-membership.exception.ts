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
	ServiceUnavailableException,
	UnprocessableEntityException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { ORGANIZATION_ERROR } from '../constants/organization-errors.constants';
import { OrganizationErrorCode } from '../enums/organization-error-code.enum';

function organizationError(
	error: (typeof ORGANIZATION_ERROR)[keyof typeof ORGANIZATION_ERROR]
) {
	return apiError(error.code, error.message);
}

export const ORGANIZATION_MEMBERSHIP_ERRORS = {
	invitationNotFound: () =>
		new NotFoundException(
			apiError(
				OrganizationErrorCode.INVITATION_NOT_FOUND,
				'Invitation not found. It may have been accepted, cancelled or expired.'
			)
		),
	invitationLimitReached: (limit: number) =>
		new ForbiddenException(
			apiError(
				OrganizationErrorCode.INVITATION_LIMIT_REACHED,
				`The organization already has ${limit} pending invitations. Cancel some before you invite more people.`
			)
		),
	invitationEmailFailed: () =>
		new ServiceUnavailableException(
			apiError(
				OrganizationErrorCode.INVITATION_EMAIL_FAILED,
				'The invitation email could not be sent, so no invitation was created. Try again in a moment.'
			)
		),
	alreadyMember: () =>
		new ConflictException(
			apiError(
				OrganizationErrorCode.ALREADY_MEMBER,
				'This person is already a member of the organization.'
			)
		),
	rolesNotFound: (roles: readonly string[]) =>
		new UnprocessableEntityException(
			apiError(
				OrganizationErrorCode.ROLE_NOT_FOUND,
				`These roles do not exist in the organization: ${roles.join(', ')}`
			)
		),
	ownerRoleDashboardOnly: () =>
		new ForbiddenException(
			apiError(
				OrganizationErrorCode.OWNER_ROLE_DASHBOARD_ONLY,
				'The owner role is given, changed and taken away only in the dashboard. Sign in to the dashboard to change who owns the organization.'
			)
		),
	baseRoleRequired: () =>
		new BadRequestException(
			organizationError(ORGANIZATION_ERROR.BASE_ROLE_REQUIRED)
		),
	roleAboveOwn: () =>
		new ForbiddenException(
			organizationError(ORGANIZATION_ERROR.ROLE_ABOVE_OWN_PERMISSIONS)
		),
	personalUnsharable: () =>
		new ForbiddenException(
			organizationError(ORGANIZATION_ERROR.PERSONAL_ORGANIZATION_UNSHARABLE)
		),
	personalRoleFixed: () =>
		new ForbiddenException(
			organizationError(ORGANIZATION_ERROR.PERSONAL_ORGANIZATION_ROLE_FIXED)
		),
} as const;
