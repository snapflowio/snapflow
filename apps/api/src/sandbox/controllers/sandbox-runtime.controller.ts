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
	Body,
	Controller,
	HttpStatus,
	Param,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { PAUSE_WITH_MANAGED_SECRETS_UNSUPPORTED } from '../../workload/constants/workload.constants';
import {
	type ResizeWorkloadDto,
	resizeWorkloadSchema,
} from '../../workload/dto/resize-workload.dto';
import { WorkloadErrorCode } from '../../workload/enums/workload-error-code.enum';
import { WorkloadRuntimeOperationService } from '../../workload/services/runtime/workload-runtime-operation.service';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import {
	type UpdateSandboxNetworkSettingsDto,
	updateSandboxNetworkSettingsSchema,
} from '../dto/update-sandbox-network-settings.dto';
import { SandboxAccessGuard } from '../guards/sandbox-access.guard';
import { SandboxService } from '../services/core/sandbox.service';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxRuntimeController {
	constructor(
		private readonly sandboxes: SandboxService,
		private readonly runtimeOperations: WorkloadRuntimeOperationService
	) {}

	@Post(':sandboxIdOrName/pause')
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-lifecycle')
	@ApiOperation({
		summary: 'Pause sandbox',
		operationId: 'pauseSandbox',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Sandbox pause has been initiated',
		schema: sandboxSchema,
	})
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description: `The sandbox is not started, uses a GPU, or has managed secrets: ${PAUSE_WITH_MANAGED_SECRETS_UNSUPPORTED}`,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.PAUSE,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
	})
	async pauseSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string
	): Promise<SandboxDto> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId
		);
		await this.runtimeOperations.pause(sandbox.workload);
		return toSandboxDto(await this.sandboxes.reload(sandbox));
	}

	@Post(':sandboxIdOrName/resize')
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-lifecycle')
	@ApiOperation({
		summary: 'Resize sandbox resources',
		operationId: 'resizeSandbox',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Sandbox has been resized',
		schema: sandboxSchema,
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			'MACHINE_UNAVAILABLE: the machine of the sandbox has no room for the requested resources',
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.RESIZE,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			body: (req: TypedRequest<ResizeWorkloadDto>) => ({
				cpu: req.body?.cpu,
				memory: req.body?.memory,
				disk: req.body?.disk,
			}),
		},
	})
	async resizeSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Body({ schema: resizeWorkloadSchema }) resizeSandboxDto: ResizeWorkloadDto
	): Promise<SandboxDto> {
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId
		);
		await this.runtimeOperations.resize(sandbox.workload, resizeSandboxDto);
		return toSandboxDto(await this.sandboxes.reload(sandbox));
	}

	@Post(':sandboxIdOrName/network-settings')
	@ApiOperation({
		summary: 'Update sandbox network settings',
		operationId: 'updateNetworkSettings',
		description:
			'Changes outbound network policy on the machine for a running sandbox (for example block all traffic, restore access, or set a CIDR allow list).',
	})
	@ApiParam({
		name: 'sandboxIdOrName',
		description: 'ID or name of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Network settings have been updated',
		schema: sandboxSchema,
	})
	@UseGuards(SandboxAccessGuard)
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.UPDATE_NETWORK_SETTINGS,
		targetType: AuditTarget.SANDBOX,
		targetIdFromRequest: (req) => req.params.sandboxIdOrName,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			body: (req: TypedRequest<UpdateSandboxNetworkSettingsDto>) => ({
				networkBlockAll: req.body?.networkBlockAll,
				networkAllowList: req.body?.networkAllowList,
				domainAllowList: req.body?.domainAllowList,
				egressBandwidthBps: req.body?.egressBandwidthBps,
			}),
		},
	})
	async updateNetworkSettings(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('sandboxIdOrName') sandboxIdOrName: string,
		@Body({ schema: updateSandboxNetworkSettingsSchema })
		networkSettings: UpdateSandboxNetworkSettingsDto
	): Promise<SandboxDto> {
		if (
			networkSettings.networkBlockAll === undefined &&
			networkSettings.networkAllowList === undefined &&
			networkSettings.domainAllowList === undefined &&
			networkSettings.egressBandwidthBps === undefined
		) {
			throw new BadRequestException(
				apiError(
					WorkloadErrorCode.NETWORK_POLICY_INVALID,
					'The request changes no network policy setting. Send at least one setting to change.'
				)
			);
		}
		const sandbox = await this.sandboxes.findOneByIdOrName(
			sandboxIdOrName,
			authContext.organizationId
		);
		await this.runtimeOperations.updateNetworkSettings(
			sandbox.workload,
			networkSettings.networkBlockAll,
			networkSettings.networkAllowList,
			networkSettings.domainAllowList,
			networkSettings.egressBandwidthBps
		);
		return toSandboxDto(await this.sandboxes.reload(sandbox));
	}
}
