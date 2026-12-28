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
	Delete,
	Get,
	HttpStatus,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { SanctionedPersonAccess } from '../../auth/decorators/sanctioned-person-access.decorator';
import {
	type AccountDeletionBlockersDto,
	accountDeletionBlockersSchema,
	type ForfeitAccountDeletionDto,
	forfeitAccountDeletionSchema,
	type ScheduleAccountDeletionDto,
	type ScheduledAccountDeletionDto,
	scheduleAccountDeletionSchema,
	scheduledAccountDeletionSchema,
} from '../../auth/dto/deletion-blockers.dto';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import {
	isOrganizationAuthContext,
	type OrganizationAuthContext,
} from '../../common/types/organization-auth-context.types';
import { MicroUsd } from '../../common/values/micro-usd.value';
import { AccountClosureService } from '../services/account-closure.service';

const signedInUserId = (request: Request): string | null =>
	isOrganizationAuthContext(request.user) ? request.user.userId : null;

@Controller('users/me')
@ApiTags(OpenApiTag.USERS)
@AllowAuthMethods([AuthMethod.SESSION])
@SanctionedPersonAccess()
export class AccountDeletionController {
	constructor(private readonly deletions: AccountClosureService) {}

	@Get('deletion-blockers')
	@ApiOperation({
		summary: 'List what blocks deleting the signed-in account',
		operationId: 'getAccountDeletionBlockers',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description:
			'Organizations, resources and funds to resolve before the account can be deleted',
		schema: accountDeletionBlockersSchema,
	})
	getDeletionBlockers(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<AccountDeletionBlockersDto> {
		return this.deletions.blockers(authContext.userId);
	}

	@Post('scheduled-deletion')
	@ApiOperation({
		summary:
			'Withdraw everything and delete the signed-in account once its funds are gone',
		operationId: 'scheduleAccountDeletion',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: scheduledAccountDeletionSchema,
	})
	@RequireFreshSession()
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.USER,
		targetIdFromRequest: signedInUserId,
	})
	scheduleDeletion(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: scheduleAccountDeletionSchema })
		input: ScheduleAccountDeletionDto
	): Promise<ScheduledAccountDeletionDto> {
		return this.deletions.schedule(
			authContext.userId,
			input.destinationAddress
		);
	}

	@Delete('scheduled-deletion')
	@ApiOperation({
		summary: 'Cancel the scheduled deletion of the signed-in account',
		operationId: 'cancelAccountDeletion',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.USER,
		targetIdFromRequest: signedInUserId,
	})
	async cancelDeletion(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<void> {
		await this.deletions.cancel(authContext.userId);
	}

	@Post('deletion-forfeit')
	@ApiOperation({
		summary:
			'Give up the small balance left in the signed-in account and delete it now',
		operationId: 'deleteAccountForfeitingFunds',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequireFreshSession()
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.USER,
		targetIdFromRequest: signedInUserId,
	})
	async deleteForfeitingFunds(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: forfeitAccountDeletionSchema })
		input: ForfeitAccountDeletionDto
	): Promise<void> {
		await this.deletions.forfeitAndDelete(
			authContext.userId,
			MicroUsd.parse(input.forfeitMicroUsd)
		);
	}
}
