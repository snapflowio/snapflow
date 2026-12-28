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
	Get,
	HttpStatus,
	Param,
	Post,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditApplication } from '../../application/decorators/audit-application.decorator';
import { ApplicationAccessGuard } from '../../application/guards/application-access.guard';
import { ApplicationService } from '../../application/services/application.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import {
	type DeployWebhookDto,
	deployWebhookSchema,
} from '../dto/auto-deploy.dto';
import { DeployWebhookUrlService } from '../services/deploy-webhook-url.service';

@Controller('applications/:applicationId')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ApplicationDeployWebhookController {
	constructor(
		private readonly applications: ApplicationService,
		private readonly actions: ServiceActionService,
		private readonly urls: DeployWebhookUrlService
	) {}

	@Get('deploy-webhook')
	@ApiOperation({
		summary: 'Get the deploy webhook of an application',
		description:
			'Anyone who has the URL can deploy the application, so it is only shown to members and API keys that may deploy.',
		operationId: 'getApplicationDeployWebhook',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deployWebhookSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	async getDeployWebhook(
		@IsOrganizationAuthContext() { organizationId }: OrganizationAuthContext,
		@Param('applicationId') applicationId: string
	): Promise<DeployWebhookDto> {
		const { service } = await this.applications.findOne(
			organizationId,
			applicationId
		);
		return { url: this.urls.of(service) };
	}

	@Post('refresh-token')
	@ApiOperation({
		summary: 'Refresh the deploy token',
		description:
			'Replaces the token of the deploy webhook URL; the old URL stops working.',
		operationId: 'refreshApplicationToken',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deployWebhookSchema })
	@UseGuards(ApplicationAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write', 'deploy'] })
	@AuditApplication(AuditAction.REFRESH_TOKEN)
	async refreshToken(
		@IsOrganizationAuthContext() { organizationId }: OrganizationAuthContext,
		@Param('applicationId') applicationId: string
	): Promise<DeployWebhookDto> {
		return {
			url: this.urls.of(
				await this.actions.refreshToken(organizationId, applicationId)
			),
		};
	}
}
