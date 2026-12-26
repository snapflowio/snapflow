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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type LiftedAccountSuspension,
	liftedAccountSuspensionSchema,
	type SuspendAccountDto,
	suspendAccountSchema,
} from '../dto/escrow/account-suspension.dto';
import {
	type SafeTransactionBatch,
	safeTransactionBatchSchema,
} from '../dto/safe/safe-transaction-batch.dto';
import { AccountSuspensionService } from '../services/funds/account-suspension.service';

const ORGANIZATION_PARAM = {
	name: 'organizationId',
	description: 'Organization ID',
} as const;

const organizationTarget = (request: Request) => request.params.organizationId;

@Controller('admin/organizations/:organizationId/suspension')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminAccountSuspensionController {
	constructor(private readonly suspensions: AccountSuspensionService) {}

	@Post()
	@ApiOperation({
		summary:
			"Suspend an organization's team wallet for fraud or unauthorized use: stops its workloads and vouchers and returns the compliance Safe batch calling suspendAccount",
		operationId: 'adminSuspendAccount',
	})
	@ApiParam(ORGANIZATION_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: safeTransactionBatchSchema,
	})
	@Audit({
		action: AuditAction.SUSPEND_ACCOUNT,
		targetType: AuditTarget.ORGANIZATION,
		targetIdFromRequest: organizationTarget,
		requestMetadata: {
			body: (request: TypedRequest<SuspendAccountDto>) => ({
				reason: request.body?.reason,
				note: request.body?.note,
			}),
		},
	})
	suspend(
		@Param('organizationId', ParseUUIDPipe) organizationId: string,
		@Body({ schema: suspendAccountSchema }) input: SuspendAccountDto
	): Promise<SafeTransactionBatch> {
		return this.suspensions.suspend(organizationId, input);
	}

	@Delete()
	@ApiOperation({
		summary:
			"Lift the suspension of an organization's team wallet: restores its access and returns the compliance Safe batch calling liftSuspension, or no batch when the escrow suspension has already ended",
		operationId: 'adminLiftAccountSuspension',
	})
	@ApiParam(ORGANIZATION_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: liftedAccountSuspensionSchema,
	})
	@Audit({
		action: AuditAction.LIFT_SUSPENSION,
		targetType: AuditTarget.ORGANIZATION,
		targetIdFromRequest: organizationTarget,
	})
	lift(
		@Param('organizationId', ParseUUIDPipe) organizationId: string
	): Promise<LiftedAccountSuspension> {
		return this.suspensions.lift(organizationId);
	}
}
