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
import { PRODUCTION_ENVIRONMENT_NAME } from '@snapflow/schemas/environment/constants/environment.constants';
import { apiError } from '../../common/utils/error/api-error.util';
import { EnvironmentErrorCode } from '../enums/environment-error-code.enum';

export const ENVIRONMENT_ERRORS = {
	nameReserved: () =>
		new BadRequestException(
			apiError(
				EnvironmentErrorCode.NAME_RESERVED,
				`You cannot create an environment with the name '${PRODUCTION_ENVIRONMENT_NAME}'`
			)
		),
	nameTaken: () =>
		new ConflictException(
			apiError(
				EnvironmentErrorCode.NAME_TAKEN,
				'An environment with this name already exists in the project. Choose another name.'
			)
		),
	defaultNotRenamable: () =>
		new BadRequestException(
			apiError(
				EnvironmentErrorCode.DEFAULT_NOT_RENAMABLE,
				'You cannot rename the default environment'
			)
		),
	defaultNotDeletable: () =>
		new BadRequestException(
			apiError(
				EnvironmentErrorCode.DEFAULT_NOT_DELETABLE,
				'You cannot delete the default environment'
			)
		),
	hasServices: () =>
		new ConflictException(
			apiError(
				EnvironmentErrorCode.HAS_SERVICES,
				'Cannot delete environment: it has active services. Delete all services first.'
			)
		),
	hasSandboxes: () =>
		new ConflictException(
			apiError(
				EnvironmentErrorCode.HAS_SANDBOXES,
				'Cannot delete environment: it has sandboxes. Delete them or move them to another environment first.'
			)
		),
	servicesOutOfReach: () =>
		new ForbiddenException(
			apiError(
				EnvironmentErrorCode.SERVICES_OUT_OF_REACH,
				'This environment has services you cannot access, so you cannot change where it deploys. Ask someone with access to all of them.'
			)
		),
	machineRequired: () =>
		new BadRequestException(
			apiError(
				EnvironmentErrorCode.MACHINE_REQUIRED,
				'A machine deploy target needs a machine. Choose a machine, or switch the deploy target to auto.'
			)
		),
	machineNotAllowed: () =>
		new BadRequestException(
			apiError(
				EnvironmentErrorCode.MACHINE_NOT_ALLOWED,
				'A machine can only be chosen for the machine deploy target. Switch the deploy target to machine, or leave the machine out.'
			)
		),
	machineNotFound: () =>
		new NotFoundException(
			apiError(
				EnvironmentErrorCode.MACHINE_NOT_FOUND,
				'The chosen machine was not found. Check the machine ID and try again.'
			)
		),
	machineUnavailable: () =>
		new ConflictException(
			apiError(
				EnvironmentErrorCode.MACHINE_UNAVAILABLE,
				'The machine of this environment is offline or does not accept workloads right now. Try again when it is back, relocate the environment or place this workload on another machine.'
			)
		),
	machineFull: () =>
		new ConflictException(
			apiError(
				EnvironmentErrorCode.MACHINE_FULL,
				'The machine of this environment has no room for this workload or takes no new workloads right now. Free capacity on it, relocate the environment or place this workload on another machine.'
			)
		),
} as const;
