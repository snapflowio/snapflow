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
	HttpCode,
	HttpStatus,
	Param,
	ParseBoolPipe,
	Post,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiQuery, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Audit } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import { ThrottlerScope } from '../../common/decorators/throttler-scope.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { TermsAcceptanceExempt } from '../../legal/decorators/terms-acceptance-exempt.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ApiPaymentRequiredResponse } from '../decorators/api-payment-required-response.decorator';
import { ApiPlacementConflictResponse } from '../decorators/api-placement-conflict-response.decorator';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import {
	type StartSandboxDto,
	startSandboxSchema,
} from '../dto/sandbox-placement.dto';
import {
	machineUnavailableErrorSchema,
	priceAboveMaximumErrorSchema,
	priceChangedErrorSchema,
} from '../dto/sandbox-placement-error.dto';
import {
	type SandboxStopRequest,
	stopSandboxQuerySchema,
} from '../dto/stop-sandbox-query.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxApiKeyBudgetService } from '../services/admission/sandbox-api-key-budget.service';
import { SandboxLifecycleService } from '../services/lifecycle/sandbox-lifecycle.service';
import { SandboxRecoveryService } from '../services/lifecycle/sandbox-recovery.service';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxLifecycleController {
	constructor(
		private readonly lifecycle: SandboxLifecycleService,
		private readonly recovery: SandboxRecoveryService,
		private readonly apiKeyBudgets: SandboxApiKeyBudgetService
	) {}

	@Delete(':sandboxIdOrName')
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-lifecycle')
	@ApiOperation({
		summary: 'Delete sandbox',
		description:
			'Accepts deletion and returns the sandbox immediately. Its machine, disk and network resources are released in the background.',
		operationId: 'deleteSandbox',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Sandbox has been deleted',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
	})
	async deleteSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string
	): Promise<SandboxDto> {
		const sandbox = await this.lifecycle.destroy(
			sandboxIdOrName,
			authContext.organizationId
		);
		return toSandboxDto(sandbox);
	}

	@Post(':sandboxIdOrName/recover')
	@HttpCode(HttpStatus.ACCEPTED)
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-lifecycle')
	@ApiOperation({
		summary: 'Recover sandbox from error state',
		description:
			'Accepts recovery and returns the durable sandbox lifecycle resource immediately.',
		operationId: 'recoverSandbox',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiQuery({
		name: 'skipStart',
		required: false,
		type: Boolean,
		description:
			'If true, the sandbox is left in STOPPED after recovery instead of being started.',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		description: 'Recovery was durably accepted.',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.RECOVER,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			query: (req) => ({
				skipStart: req.query?.skipStart === 'true',
			}),
		},
	})
	async recoverSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Query('skipStart', new ParseBoolPipe({ optional: true }))
		skipStart?: boolean
	): Promise<SandboxDto> {
		const recoveredSandbox = await this.recovery.recover(
			sandboxIdOrName,
			authContext.organizationId,
			skipStart
		);
		return toSandboxDto(recoveredSandbox);
	}

	@Post(':sandboxIdOrName/start')
	@HttpCode(HttpStatus.ACCEPTED)
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-lifecycle')
	@ApiOperation({
		summary: 'Start or resume sandbox',
		description:
			'Accepts a start, restore, or resume transition and returns the durable sandbox lifecycle resource immediately. The transition taken depends on the current sandbox state.',
		operationId: 'startSandbox',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		description: 'Sandbox lifecycle transition was durably accepted.',
		schema: sandboxSchema,
	})
	@ApiPlacementConflictResponse(
		machineUnavailableErrorSchema,
		priceChangedErrorSchema,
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
	async startSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Body({ schema: startSandboxSchema }) input: StartSandboxDto
	): Promise<SandboxDto> {
		const sbx = await this.lifecycle.start(
			sandboxIdOrName,
			authContext.organizationId,
			input,
			(manager) =>
				this.apiKeyBudgets.assertRuns(manager, authContext, sandboxIdOrName)
		);
		return toSandboxDto(sbx);
	}

	@Post(':sandboxIdOrName/stop')
	@TermsAcceptanceExempt()
	@HttpCode(HttpStatus.OK)
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-lifecycle')
	@ApiOperation({
		summary: 'Stop sandbox',
		description:
			'Accepts a stop and returns the sandbox immediately. The workload receives its stop signal and has its grace period to exit before it is killed. Call awaitSandboxStateChange until its state is stopped. A stopped sandbox keeps its disk and can be started again.',
		operationId: 'stopSandbox',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Sandbox has been stopped',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.STOP,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			query: (req) => ({
				force: req.query?.force === 'true',
				gracePeriodSeconds: req.query?.gracePeriodSeconds,
			}),
		},
	})
	async stopSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Query({ schema: stopSandboxQuerySchema }) stop: SandboxStopRequest
	): Promise<SandboxDto> {
		const sandbox = await this.lifecycle.stop(
			sandboxIdOrName,
			authContext.organizationId,
			stop
		);
		return toSandboxDto(sandbox);
	}

	@Post(':sandboxIdOrName/archive')
	@HttpCode(HttpStatus.OK)
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-lifecycle')
	@ApiOperation({
		summary: 'Archive sandbox',
		description:
			'Archives a stopped sandbox to free disk quota. Starting it again restores it from the archive.',
		operationId: 'archiveSandbox',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Sandbox has been archived',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.ARCHIVE,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
	})
	async archiveSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string
	): Promise<SandboxDto> {
		const sandbox = await this.lifecycle.archive(
			sandboxIdOrName,
			authContext.organizationId
		);
		return toSandboxDto(sandbox);
	}
}
