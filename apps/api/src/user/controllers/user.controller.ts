/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Body,
	Controller,
	Get,
	HttpStatus,
	NotFoundException,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { SanctionedPersonAccess } from '../../auth/decorators/sanctioned-person-access.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type OnboardingProgressDto,
	onboardingProgressSchema,
} from '../dto/onboarding-progress.dto';
import { toUserDto, type UserDto, userSchema } from '../dto/user.dto';
import { UserService } from '../services/user.service';
import { userNotFound } from '../utils/user-error.util';

@Controller('users')
@ApiTags(OpenApiTag.USERS)
@AllowAuthMethods([AuthMethod.SESSION, AuthMethod.API_KEY])
export class UserController {
	constructor(private readonly userService: UserService) {}

	@Get('me')
	@SanctionedPersonAccess()
	@ApiOperation({
		summary: 'Get authenticated user',
		operationId: 'getAuthenticatedUser',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'User details',
		schema: userSchema,
	})
	async getAuthenticatedUser(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<UserDto> {
		const user = await this.userService.findOne(authContext.userId);
		if (!user) {
			throw new NotFoundException(userNotFound(authContext.userId));
		}
		return toUserDto(user);
	}

	@Post('me/onboarding')
	@AllowAuthMethods([AuthMethod.SESSION])
	@ApiOperation({
		summary: 'Record setup progress',
		operationId: 'recordOnboardingProgress',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: userSchema })
	async recordOnboardingProgress(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: onboardingProgressSchema }) input: OnboardingProgressDto
	): Promise<UserDto> {
		return toUserDto(
			await this.userService.recordOnboardingProgress(authContext.userId, input)
		);
	}

	@Post('me/onboarding/completion')
	@AllowAuthMethods([AuthMethod.SESSION])
	@ApiOperation({
		summary: 'Finish or skip setup',
		operationId: 'completeOnboarding',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: userSchema })
	async completeOnboarding(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<UserDto> {
		return toUserDto(
			await this.userService.completeOnboarding(authContext.userId)
		);
	}
}
