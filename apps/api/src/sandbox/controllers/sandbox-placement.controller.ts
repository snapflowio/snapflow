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
	Param,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type SandboxPriceDto,
	sandboxPriceSchema,
} from '../../marketplace/dto/sandbox-price.dto';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { WorkloadPlacementControlService } from '../../placement/services/workload-placement-control.service';
import {
	type MoveSandboxDto,
	moveSandboxSchema,
} from '../../workload/dto/placement.dto';
import {
	machineUnavailableErrorSchema,
	priceAboveMaximumErrorSchema,
} from '../../workload/dto/placement-error.dto';
import { ApiPaymentRequiredResponse } from '../decorators/api-payment-required-response.decorator';
import { ApiPlacementConflictResponse } from '../decorators/api-placement-conflict-response.decorator';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxService } from '../services/core/sandbox.service';
import { SandboxLifecycleService } from '../services/lifecycle/sandbox-lifecycle.service';

const SANDBOX_PARAMETER = {
	name: 'sandboxIdOrName',
	description: 'ID or name of the sandbox',
	type: 'string',
} as const;

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxPlacementController {
	constructor(
		private readonly sandboxes: SandboxService,
		private readonly lifecycle: SandboxLifecycleService,
		private readonly placementControl: WorkloadPlacementControlService
	) {}

	@Post(':sandboxIdOrName/move')
	@ApiOperation({
		summary: 'Move a stopped sandbox to another machine',
		description:
			'Restores the latest backup onto the named machine, or onto the best matching machine at no more than the current price, and pins the sandbox there at a new placement price.',
		operationId: 'moveSandbox',
	})
	@ApiParam(SANDBOX_PARAMETER)
	@ApiContractResponse({ status: HttpStatus.ACCEPTED, schema: sandboxSchema })
	@ApiPlacementConflictResponse(
		machineUnavailableErrorSchema,
		priceAboveMaximumErrorSchema
	)
	@ApiPaymentRequiredResponse()
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.START,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
	})
	async moveSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Body({ schema: moveSandboxSchema }) input: MoveSandboxDto
	): Promise<SandboxDto> {
		return toSandboxDto(
			await this.lifecycle.move(sandboxIdOrName, authContext, input)
		);
	}

	@Get(':sandboxIdOrName/price')
	@ApiOperation({
		summary: 'Get the price a sandbox runs at',
		operationId: 'getSandboxPrice',
	})
	@ApiParam(SANDBOX_PARAMETER)
	@ApiContractResponse({ status: HttpStatus.OK, schema: sandboxPriceSchema })
	@UseGuards(SandboxAccessGuard)
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	async getSandboxPrice(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string
	): Promise<SandboxPriceDto> {
		return this.placementControl.describePrice(
			(
				await this.sandboxes.findOneByIdOrName(
					sandboxIdOrName,
					authContext.organizationId
				)
			).workload
		);
	}
}
