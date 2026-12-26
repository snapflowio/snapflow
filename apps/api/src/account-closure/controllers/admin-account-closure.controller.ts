/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	HttpCode,
	HttpStatus,
	NotFoundException,
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { apiError } from '../../common/utils/error/api-error.util';
import { OrganizationSuspensionService } from '../../organization/services/organization-suspension.service';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	ACCOUNT_CLOSURE_ROUTE,
	AccountClosureErrorCode,
} from '../constants/account-closure.constants';

@Controller(ACCOUNT_CLOSURE_ROUTE.ADMIN)
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminAccountClosureController {
	constructor(private readonly suspensions: OrganizationSuspensionService) {}

	@Post(':userId/contract-reinstatement')
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiOperation({
		summary:
			'Reinstate an account whose contract ended: the account is no longer deleted when its export period is over, and the contract-ended suspension of the organizations it solely owns is lifted. Also works for an account that solely owns no organization',
		operationId: 'adminReinstateAccountContract',
	})
	@ApiParam({ name: 'userId', description: 'User ID' })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.UNSUSPEND,
		targetType: AuditTarget.USER,
		targetIdFromRequest: (request) => request.params.userId,
	})
	async reinstateContract(
		@Param('userId', ParseUUIDPipe) userId: string
	): Promise<void> {
		if (await this.suspensions.reinstateContractEndedAccount(userId)) return;
		throw new NotFoundException(
			apiError(
				AccountClosureErrorCode.CONTRACT_NOT_ENDED,
				'The account has no ended contract to reinstate.'
			)
		);
	}
}
