/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	ForbiddenException,
	NotFoundException,
	UnprocessableEntityException,
} from '@nestjs/common';
import { apiError } from '../../common/utils/error/api-error.util';
import { ORGANIZATION_ERROR } from '../constants/organization-errors.constants';
import { OrganizationErrorCode } from '../enums/organization-error-code.enum';

export const MEMBER_ACCESS_ERRORS = {
	memberNotFound: () =>
		new NotFoundException(
			apiError(OrganizationErrorCode.MEMBER_NOT_FOUND, 'Member not found')
		),
	projectsNotFound: () =>
		new UnprocessableEntityException(
			apiError(
				OrganizationErrorCode.MEMBER_ACCESS_INVALID,
				'One or more projects were not found in your organization. Reload the project list and try again.'
			)
		),
	outsideOwnAccess: () =>
		new ForbiddenException(
			apiError(
				OrganizationErrorCode.MEMBER_ACCESS_ABOVE_OWN,
				'You can only give access to projects, environments and services you can reach yourself. Ask an owner or admin of the organization to add the others.'
			)
		),
	removalOutsideOwnAccess: () =>
		new ForbiddenException(
			apiError(
				OrganizationErrorCode.MEMBER_ACCESS_ABOVE_OWN,
				'You can only remove access to projects, environments and services you can reach yourself. Ask an owner or admin of the organization to remove the others.'
			)
		),
	memberAboveOwn: () =>
		new ForbiddenException(
			apiError(
				ORGANIZATION_ERROR.MEMBER_ABOVE_OWN_PERMISSIONS.code,
				ORGANIZATION_ERROR.MEMBER_ABOVE_OWN_PERMISSIONS.message
			)
		),
	environmentsNotInProject: (projectId: string) =>
		new UnprocessableEntityException(
			apiError(
				OrganizationErrorCode.MEMBER_ACCESS_INVALID,
				`One or more environments do not belong to project ${projectId}. Reload the project and try again.`
			)
		),
	servicesNotInProject: (projectId: string) =>
		new UnprocessableEntityException(
			apiError(
				OrganizationErrorCode.MEMBER_ACCESS_INVALID,
				`One or more services do not belong to project ${projectId}. Reload the project and try again.`
			)
		),
	environmentRequired: () =>
		new ForbiddenException(
			apiError(
				OrganizationErrorCode.API_KEY_LIMITED_TO_PROJECTS,
				'This API key is limited to some projects. Send the ID of an environment in one of them, or use a key for all projects.'
			)
		),
	keyLimitedToProjects: () =>
		new ForbiddenException(
			apiError(
				OrganizationErrorCode.API_KEY_LIMITED_TO_PROJECTS,
				'This API key is limited to some projects and cannot add new ones. Use a key for all projects, or create the project in the dashboard and add it to the key.'
			)
		),
} as const;
