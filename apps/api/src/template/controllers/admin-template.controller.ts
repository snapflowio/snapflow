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
	HttpCode,
	HttpStatus,
	Param,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { Audit, TypedRequest } from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { AdminCredentialPermission } from '../../auth/decorators/admin-credential-permission.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import { TEMPLATE_CANARY_PERMISSIONS } from '../constants/template-deployment.constants';
import {
	type AdminTemplateDto,
	type AdminTemplateVersionDto,
	adminTemplateSchema,
	adminTemplateVersionSchema,
	type RecordTemplateVerificationDto,
	recordTemplateVerificationSchema,
	type TemplateVersionParamsDto,
	templateVersionParamsSchema,
} from '../dto/admin-template.dto';
import { TemplateAdminService } from '../services/template-admin.service';

@Controller('admin/templates')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminTemplateController {
	constructor(private readonly admin: TemplateAdminService) {}

	@Get()
	@AllowAuthMethods([AuthMethod.SESSION, AuthMethod.API_KEY])
	@AdminCredentialPermission(TEMPLATE_CANARY_PERMISSIONS)
	@ApiOperation({
		summary: 'List templates with every version and its verification',
		operationId: 'adminListTemplates',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminTemplateSchema,
		isArray: true,
	})
	list(): Promise<AdminTemplateDto[]> {
		return this.admin.list();
	}

	@Post(':templateId/versions/:versionKey/verification')
	@AllowAuthMethods([AuthMethod.SESSION, AuthMethod.API_KEY])
	@AdminCredentialPermission(TEMPLATE_CANARY_PERMISSIONS)
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Record that the canary verified a template version',
		description:
			'Marks the version as verified; it becomes the deployable version once its snapshot is active and no newer version is verified.',
		operationId: 'adminRecordTemplateVerification',
	})
	@ApiParam({ name: 'templateId', description: 'Template ID' })
	@ApiParam({ name: 'versionKey', description: 'Version key' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminTemplateVersionSchema,
	})
	@Audit({
		action: AuditAction.VERIFY,
		targetType: AuditTarget.TEMPLATE,
		targetIdFromRequest: (req) => req.params.templateId,
		requestMetadata: {
			params: (req) => ({ versionKey: req.params.versionKey }),
			body: (req: TypedRequest<RecordTemplateVerificationDto>) => ({
				runId: req.body?.runId,
			}),
		},
	})
	recordVerification(
		@Param({ schema: templateVersionParamsSchema })
		params: TemplateVersionParamsDto,
		@Body({ schema: recordTemplateVerificationSchema })
		request: RecordTemplateVerificationDto
	): Promise<AdminTemplateVersionDto> {
		return this.admin.recordVerification(params, {
			runId: request.runId,
			verifiedAt: new Date(),
		});
	}
}
