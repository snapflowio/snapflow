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
	Header,
	HttpCode,
	HttpStatus,
	Param,
	Post,
	Req,
} from '@nestjs/common';
import {
	ApiOperation,
	ApiParam,
	ApiProduces,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { AvailableInMaintenance } from '../../settings/guards/maintenance.guard';
import { TEMPLATE_ICON } from '../constants/template.constants';
import {
	type TemplateDto,
	type TemplateParamsDto,
	templateParamsSchema,
	templateSchema,
} from '../dto/template.dto';
import {
	type TemplateQuoteDto,
	type TemplateQuoteRequestDto,
	templateQuoteRequestSchema,
	templateQuoteSchema,
} from '../dto/template-quote.dto';
import { TemplateCatalogService } from '../services/template-catalog.service';
import { TemplateQuoteService } from '../services/template-quote.service';

const TEMPLATE_ID_PARAM = {
	name: 'templateId',
	description: 'Template ID, such as minecraft-java',
} as const;

@Controller('templates')
@ApiTags(OpenApiTag.TEMPLATES)
@ApiErrorResponse()
export class TemplateController {
	constructor(
		private readonly catalog: TemplateCatalogService,
		private readonly quotes: TemplateQuoteService
	) {}

	@Get()
	@PublicEndpoint()
	@AvailableInMaintenance()
	@ApiOperation({
		summary: 'List the one-click templates',
		description:
			'Every template of the catalog with its inputs, resources, licences and whether it can be deployed now.',
		operationId: 'listTemplates',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: templateSchema,
		isArray: true,
	})
	list(): Promise<TemplateDto[]> {
		return this.catalog.list();
	}

	@Get(':templateId')
	@PublicEndpoint()
	@AvailableInMaintenance()
	@ApiOperation({
		summary: 'Get a one-click template',
		operationId: 'getTemplate',
	})
	@ApiParam(TEMPLATE_ID_PARAM)
	@ApiContractResponse({ status: HttpStatus.OK, schema: templateSchema })
	get(
		@Param({ schema: templateParamsSchema }) params: TemplateParamsDto
	): Promise<TemplateDto> {
		return this.catalog.get(params.templateId);
	}

	@Get(`:templateId/${TEMPLATE_ICON.fileName}`)
	@PublicEndpoint()
	@AvailableInMaintenance()
	@Header('Content-Type', TEMPLATE_ICON.contentType)
	@Header('Content-Security-Policy', TEMPLATE_ICON.contentSecurityPolicy)
	@Header('X-Content-Type-Options', 'nosniff')
	@Header('Cache-Control', TEMPLATE_ICON.cacheControl)
	@ApiOperation({
		summary: 'Get the icon of a one-click template',
		operationId: 'getTemplateIcon',
	})
	@ApiParam(TEMPLATE_ID_PARAM)
	@ApiProduces(TEMPLATE_ICON.contentType)
	@ApiResponse({ status: HttpStatus.OK, schema: { type: 'string' } })
	icon(
		@Param({ schema: templateParamsSchema }) params: TemplateParamsDto
	): string {
		return this.catalog.iconSvg(params.templateId);
	}

	@Post(':templateId/quote')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Quote a one-click template against current machine offers',
		description:
			'Works out the resources the template needs for the given inputs and overrides, and quotes them like a sandbox. The quote is an expiring estimate and does not reserve a machine.',
		operationId: 'quoteTemplate',
	})
	@ApiParam(TEMPLATE_ID_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: templateQuoteSchema,
	})
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	quote(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param({ schema: templateParamsSchema }) params: TemplateParamsDto,
		@Body({ schema: templateQuoteRequestSchema })
		request: TemplateQuoteRequestDto,
		@Req() httpRequest: Request
	): Promise<TemplateQuoteDto> {
		return this.quotes.quote(
			params.templateId,
			request,
			authContext.organizationId,
			httpRequest.ip
		);
	}
}
