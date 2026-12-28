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
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { AuditCompose } from '../../compose/decorators/audit-compose.decorator';
import { ComposeAccessGuard } from '../../compose/guards/compose-access.guard';
import { ComposeService } from '../../compose/services/compose.service';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ServiceActionService } from '../../service/services/actions/service-action.service';
import {
	type DeployWebhookDto,
	deployWebhookSchema,
} from '../dto/auto-deploy.dto';
import { DeployWebhookUrlService } from '../services/deploy-webhook-url.service';

@Controller('compose/:composeId')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class ComposeDeployWebhookController {
	constructor(
		private readonly projects: ComposeService,
		private readonly actions: ServiceActionService,
		private readonly urls: DeployWebhookUrlService
	) {}

	@Get('deploy-webhook')
	@ApiOperation({
		summary: 'Get the deploy webhook of a Compose project',
		description:
			'Anyone who has the URL can deploy the project, so it is only shown to members and API keys that may deploy.',
		operationId: 'getComposeDeployWebhook',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deployWebhookSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['deploy'] })
	async getDeployWebhook(
		@IsOrganizationAuthContext() { organizationId }: OrganizationAuthContext,
		@Param('composeId') composeId: string
	): Promise<DeployWebhookDto> {
		const { service } = await this.projects.findOne(organizationId, composeId);
		return { url: this.urls.of(service) };
	}

	@Post('refresh-token')
	@ApiOperation({
		summary: 'Refresh the deploy token of a Compose project',
		description:
			'Replaces the token of the deploy webhook URL; the old URL stops working.',
		operationId: 'refreshComposeToken',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deployWebhookSchema })
	@UseGuards(ComposeAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write', 'deploy'] })
	@AuditCompose(AuditAction.REFRESH_TOKEN)
	async refreshToken(
		@IsOrganizationAuthContext() { organizationId }: OrganizationAuthContext,
		@Param('composeId') composeId: string
	): Promise<DeployWebhookDto> {
		return {
			url: this.urls.of(
				await this.actions.refreshToken(organizationId, composeId)
			),
		};
	}
}
