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
	ParseEnumPipe,
	ParseUUIDPipe,
	Post,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type CloseOfacReportDto,
	closeOfacReportSchema,
	type FileOfacReportDto,
	fileOfacReportSchema,
	type ListOfacReportsQueryDto,
	listOfacReportsQuerySchema,
	type OfacReportDto,
	type OfacReportPageDto,
	ofacReportPageSchema,
	ofacReportSchema,
	toOfacReportDto,
} from '../dto/sanctions/ofac-report.dto';
import {
	type SanctionsListStatusDto,
	sanctionsListStatusSchema,
} from '../dto/sanctions/sanctions-list-source.dto';
import { SanctionsListSource } from '../enums/sanctions/sanctions-list-source.enum';
import { SanctionsAdminService } from '../services/sanctions/sanctions-admin.service';
import { SanctionsReportingService } from '../services/sanctions/sanctions-reporting.service';

const reportTarget = (request: Request) => request.params.reportId;

@Controller('admin/sanctions')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminOfacReportController {
	constructor(
		private readonly admin: SanctionsAdminService,
		private readonly reporting: SanctionsReportingService
	) {}

	@Get('reports')
	@ApiOperation({
		summary: 'List OFAC reports, soonest due first',
		operationId: 'adminListOfacReports',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: ofacReportPageSchema })
	list(
		@Query({ schema: listOfacReportsQuerySchema })
		query: ListOfacReportsQueryDto
	): Promise<OfacReportPageDto> {
		return this.admin.listReports(query);
	}

	@Post('reports/:reportId/filed')
	@ApiOperation({
		summary:
			'Record that an OFAC report was filed in the OFAC Reporting System',
		operationId: 'adminFileOfacReport',
	})
	@ApiParam({ name: 'reportId', description: 'OFAC report ID' })
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: ofacReportSchema })
	@Audit({
		action: AuditAction.FILE_OFAC_REPORT,
		targetType: AuditTarget.OFAC_REPORT,
		targetIdFromRequest: reportTarget,
	})
	async file(
		@Param('reportId', ParseUUIDPipe) reportId: string,
		@Body({ schema: fileOfacReportSchema }) input: FileOfacReportDto,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<OfacReportDto> {
		return toOfacReportDto(
			await this.reporting.markFiled(reportId, input, context.userId)
		);
	}

	@Post('reports/:reportId/closed')
	@ApiOperation({
		summary:
			'Close an OFAC report draft that needs no filing, with the reason; it leaves the to-do list and the deadline alerts stop',
		operationId: 'adminCloseOfacReport',
	})
	@ApiParam({ name: 'reportId', description: 'OFAC report ID' })
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: ofacReportSchema })
	@Audit({
		action: AuditAction.CLOSE_OFAC_REPORT,
		targetType: AuditTarget.OFAC_REPORT,
		targetIdFromRequest: reportTarget,
	})
	async close(
		@Param('reportId', ParseUUIDPipe) reportId: string,
		@Body({ schema: closeOfacReportSchema }) input: CloseOfacReportDto,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<OfacReportDto> {
		return toOfacReportDto(
			await this.reporting.closeUnrequired(reportId, input, context.userId)
		);
	}

	@Get('lists')
	@ApiOperation({
		summary:
			'Show the stored version of each sanctions list and any held update',
		operationId: 'adminListSanctionsLists',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sanctionsListStatusSchema,
		isArray: true,
	})
	lists(): Promise<SanctionsListStatusDto[]> {
		return this.admin.listSources();
	}

	@Post('lists/:source/approve')
	@ApiOperation({
		summary:
			'Approve a held sanctions list update that grew more than expected; the next sync stores it',
		operationId: 'adminApproveSanctionsList',
	})
	@ApiParam({ name: 'source', enum: Object.values(SanctionsListSource) })
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: sanctionsListStatusSchema,
	})
	@Audit({
		action: AuditAction.APPROVE_SANCTIONS_LIST,
		targetType: AuditTarget.SANCTIONS_LIST,
		targetIdFromRequest: (request: Request) => request.params.source,
	})
	approve(
		@Param('source', new ParseEnumPipe(SanctionsListSource))
		source: SanctionsListSource,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SanctionsListStatusDto> {
		return this.admin.approveHeld(source, context.userId);
	}
}
