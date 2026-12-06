/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { EntityManager } from '@mikro-orm/postgresql';
import {
	Controller,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiOperation,
	ApiParam,
	ApiTags,
} from '@nestjs/swagger';
import { Audit } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import { Sandbox } from '../entities/sandbox.entity';
import { SandboxNotFoundException } from '../exceptions/sandbox-not-found.exception';
import { SandboxRecoveryService } from '../services/lifecycle/sandbox-recovery.service';

@Controller('admin/sandbox')
@ApiTags(OpenApiTag.ADMIN)
@ApiBearerAuth()
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminSandboxController {
	constructor(
		private readonly recovery: SandboxRecoveryService,
		private readonly entityManager: EntityManager
	) {}

	@Post(':sandboxId/recover')
	@HttpCode(HttpStatus.OK)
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
		targetIdFromRequest: (req) => req.params.sandboxId,
		targetIdFromResult: (result: SandboxDto) => result?.id,
	})
	async recoverSandbox(
		@Param('sandboxId', ParseUUIDPipe) sandboxId: string
	): Promise<SandboxDto> {
		const sandbox = await this.entityManager.findOne(
			Sandbox,
			{ id: sandboxId },
			{ fields: ['organizationId'], disableIdentityMap: true }
		);
		if (!sandbox) {
			throw new SandboxNotFoundException();
		}
		const recoveredSandbox = await this.recovery.recover(
			sandboxId,
			sandbox.organizationId
		);
		return toSandboxDto(recoveredSandbox);
	}
}
