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
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	MACHINE_ENROLLMENT_KEY_CREATOR_PERMISSIONS,
	MACHINE_ENROLLMENT_KEY_READER_PERMISSIONS,
} from '../../auth/constants/machine-enrollment-key.constants';
import { ForbidImpersonation } from '../../auth/decorators/forbid-impersonation.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreatedMachineEnrollmentKeyDto,
	type CreateMachineEnrollmentKeyDto,
	createdMachineEnrollmentKeySchema,
	createMachineEnrollmentKeySchema,
	type MachineEnrollmentKeyListDto,
	machineEnrollmentKeyListSchema,
} from '../dto/machine-enrollment-key.dto';
import { MachineEnrollmentKeyDirectoryService } from '../services/enrollment/machine-enrollment-key-directory.service';

@Controller('machines/enrollment-keys')
@ApiTags(OpenApiTag.MACHINES)
export class MachineEnrollmentKeyController {
	constructor(private readonly keys: MachineEnrollmentKeyDirectoryService) {}

	@Post()
	@ForbidImpersonation()
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary:
			'Create an enrollment key for the active organization and the command that installs and enrolls a machine with it',
		description:
			'Works with a session or an API key that holds machines:write. The key creator must also be allowed to create API keys, because the enrollment key acts for them.',
		operationId: 'createMachineEnrollmentKey',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: createdMachineEnrollmentKeySchema,
	})
	@RequiredOrganizationPermissions({
		machines: [...MACHINE_ENROLLMENT_KEY_CREATOR_PERMISSIONS.machines],
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.API_KEY,
		targetIdFromResult: (result: CreatedMachineEnrollmentKeyDto) => result.id,
		requestMetadata: {
			body: (request: TypedRequest<CreateMachineEnrollmentKeyDto>) => ({
				name: request.body?.name,
				singleUse: request.body?.singleUse,
				expiresIn: request.body?.expiresIn,
			}),
		},
	})
	create(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createMachineEnrollmentKeySchema })
		input: CreateMachineEnrollmentKeyDto
	): Promise<CreatedMachineEnrollmentKeyDto> {
		return this.keys.create(authContext, input);
	}

	@Get()
	@ApiOperation({
		summary: "List the active organization's enrollment keys, newest first",
		operationId: 'listMachineEnrollmentKeys',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineEnrollmentKeyListSchema,
	})
	@RequiredOrganizationPermissions({
		machines: [...MACHINE_ENROLLMENT_KEY_READER_PERMISSIONS.machines],
	})
	list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<MachineEnrollmentKeyListDto> {
		return this.keys.list(authContext.organizationId);
	}

	@Delete(':keyId')
	@ApiOperation({
		summary: 'Revoke an enrollment key; machines it enrolled stay enrolled',
		operationId: 'revokeMachineEnrollmentKey',
	})
	@ApiParam({ name: 'keyId', format: 'uuid' })
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequiredOrganizationPermissions({
		machines: [...MACHINE_ENROLLMENT_KEY_CREATOR_PERMISSIONS.machines],
	})
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.API_KEY,
		targetIdFromRequest: (request) => request.params.keyId,
	})
	revoke(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('keyId', ParseUUIDPipe) keyId: string
	): Promise<void> {
		return this.keys.revoke(authContext.organizationId, keyId);
	}
}
