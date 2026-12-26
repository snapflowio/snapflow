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
	HttpStatus,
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
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import { UNBUDGETED_START } from '../../workload/constants/start-admission.constants';
import { WorkloadRecoveryService } from '../../workload/services/lifecycle/workload-recovery.service';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import { SandboxService } from '../services/core/sandbox.service';

@Controller('admin/sandbox')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminSandboxController {
	constructor(
		private readonly recovery: WorkloadRecoveryService,
		private readonly sandboxes: SandboxService
	) {}

	@Post(':sandboxId/recover')
	@ApiOperation({
		summary: 'Recover sandbox from error state as an admin',
		operationId: 'adminRecoverSandbox',
	})
	@ApiParam({
		name: 'sandboxId',
		description: 'ID of the sandbox',
		type: 'string',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		description: 'Recovery initiated',
		schema: sandboxSchema,
	})
	@Audit({
		action: AuditAction.RECOVER,
		targetType: AuditTarget.SANDBOX,
		organizationIdFromResult: (result: SandboxDto) => result.organizationId,
		targetIdFromRequest: (req) => req.params.sandboxId,
		targetIdFromResult: (result: SandboxDto) => result?.id,
	})
	async recoverSandbox(
		@Param('sandboxId', ParseUUIDPipe) sandboxId: string
	): Promise<SandboxDto> {
		const sandbox = await this.sandboxes.findOne(sandboxId, true);
		await this.recovery.recover(sandbox.workload, UNBUDGETED_START);
		return toSandboxDto(await this.sandboxes.reload(sandbox));
	}
}
