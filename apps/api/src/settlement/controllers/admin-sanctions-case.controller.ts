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
	HttpCode,
	HttpStatus,
	Param,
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
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredSystemRole } from '../../user/decorators/required-system-role.decorator';
import { SystemRole } from '../../user/enums/system-role.enum';
import {
	type SafeTransactionBatch,
	safeTransactionBatchSchema,
} from '../dto/safe/safe-transaction-batch.dto';
import {
	type BlockedPropertyBatchDto,
	blockedPropertyBatchSchema,
	type RecordBlockedPropertyBatchDto,
	recordBlockedPropertyBatchSchema,
} from '../dto/sanctions/blocked-property-batch.dto';
import {
	type DecideSanctionsCaseDto,
	decideSanctionsCaseSchema,
	type LicenseSanctionsCaseDto,
	type ListSanctionsCasesQueryDto,
	licenseSanctionsCaseSchema,
	listSanctionsCasesQuerySchema,
	type SanctionsCaseDto,
	type SanctionsCasePageDto,
	sanctionsCasePageSchema,
	sanctionsCaseSchema,
} from '../dto/sanctions/sanctions-case.dto';
import { SanctionsCaseDecision } from '../enums/sanctions/sanctions-case-decision.enum';
import { BlockedPropertyService } from '../services/sanctions/blocked-property.service';
import { SanctionsAdminService } from '../services/sanctions/sanctions-admin.service';
import { SanctionsAppealService } from '../services/sanctions/sanctions-appeal.service';
import {
	type CaseDecisionInput,
	SanctionsCaseService,
} from '../services/sanctions/sanctions-case.service';

const CASE_PARAM = {
	name: 'caseId',
	description: 'Sanctions case ID',
} as const;

const BATCH_PARAM = {
	name: 'batchId',
	description: 'Blocked property batch ID',
} as const;

const caseTarget = (request: Request) => request.params.caseId;

const batchTarget = (request: Request) => request.params.batchId;

@Controller('admin/sanctions-cases')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminSanctionsCaseController {
	constructor(
		private readonly admin: SanctionsAdminService,
		private readonly cases: SanctionsCaseService,
		private readonly property: BlockedPropertyService,
		private readonly appeals: SanctionsAppealService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List sanctions cases, newest first',
		operationId: 'adminListSanctionsCases',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: sanctionsCasePageSchema,
	})
	list(
		@Query({ schema: listSanctionsCasesQuerySchema })
		query: ListSanctionsCasesQueryDto
	): Promise<SanctionsCasePageDto> {
		return this.admin.listCases(query);
	}

	@Get(':caseId')
	@ApiOperation({
		summary: 'Get a sanctions case with its list matches',
		operationId: 'adminGetSanctionsCase',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({ status: HttpStatus.OK, schema: sanctionsCaseSchema })
	get(
		@Param('caseId', ParseUUIDPipe) caseId: string
	): Promise<SanctionsCaseDto> {
		return this.admin.getCase(caseId);
	}

	@Post(':caseId/confirm')
	@ApiOperation({
		summary:
			'Confirm a sanctions match: service stays stopped and the OFAC blocking report is drafted',
		operationId: 'adminConfirmSanctionsCase',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: sanctionsCaseSchema,
	})
	@Audit({
		action: AuditAction.CONFIRM_SANCTIONS_CASE,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
	})
	confirm(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Body({ schema: decideSanctionsCaseSchema }) input: DecideSanctionsCaseDto,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SanctionsCaseDto> {
		return this.decide(
			caseId,
			{ ...input, decision: SanctionsCaseDecision.CONFIRM },
			context
		);
	}

	@Post(':caseId/clear')
	@ApiOperation({
		summary:
			'Clear a sanctions case as a false match: service resumes and the match is not raised again',
		operationId: 'adminClearSanctionsCase',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: sanctionsCaseSchema,
	})
	@Audit({
		action: AuditAction.CLEAR_SANCTIONS_CASE,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
	})
	clear(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Body({ schema: decideSanctionsCaseSchema }) input: DecideSanctionsCaseDto,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SanctionsCaseDto> {
		return this.decide(
			caseId,
			{ ...input, decision: SanctionsCaseDecision.CLEAR },
			context
		);
	}

	@Post(':caseId/delist')
	@ApiOperation({
		summary:
			'Close a sanctions case after the party left every list: service resumes and blocked property can be released',
		operationId: 'adminDelistSanctionsCase',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: sanctionsCaseSchema,
	})
	@Audit({
		action: AuditAction.DELIST_SANCTIONS_CASE,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
	})
	delist(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Body({ schema: decideSanctionsCaseSchema }) input: DecideSanctionsCaseDto,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SanctionsCaseDto> {
		return this.decide(
			caseId,
			{ ...input, decision: SanctionsCaseDecision.DELIST },
			context
		);
	}

	@Post(':caseId/license')
	@ApiOperation({
		summary:
			'Close a sanctions case under an OFAC specific licence: service resumes as the licence allows',
		operationId: 'adminLicenseSanctionsCase',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: sanctionsCaseSchema,
	})
	@Audit({
		action: AuditAction.LICENSE_SANCTIONS_CASE,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
	})
	license(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Body({ schema: licenseSanctionsCaseSchema })
		input: LicenseSanctionsCaseDto,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SanctionsCaseDto> {
		return this.decide(
			caseId,
			{ ...input, decision: SanctionsCaseDecision.LICENSE },
			context
		);
	}

	@Post(':caseId/appeal/reject')
	@ApiOperation({
		summary:
			'Answer the waiting appeal of a sanctions case with "rejected" without changing the case',
		operationId: 'adminRejectSanctionsAppeal',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: sanctionsCaseSchema,
	})
	@Audit({
		action: AuditAction.REJECT_SANCTIONS_APPEAL,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
	})
	async rejectAppeal(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SanctionsCaseDto> {
		await this.appeals.reject(caseId, context.userId);
		return this.admin.getCase(caseId);
	}

	@Post(':caseId/blocked-property-transfer')
	@ApiOperation({
		summary:
			"Build the treasury Safe batch that moves a host's blocked earnings not yet moved to the Blocked Property Safe; returns the same batch until it is recorded as executed or discarded",
		operationId: 'adminSanctionsBlockedPropertyTransfer',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: safeTransactionBatchSchema,
	})
	@Audit({
		action: AuditAction.TRANSFER_BLOCKED_PROPERTY,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
	})
	transfer(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SafeTransactionBatch> {
		return this.property.buildTransfer(caseId, context.userId);
	}

	@Post(':caseId/blocked-property-release')
	@ApiOperation({
		summary:
			'Build the Blocked Property Safe batch that releases blocked earnings after the case closed: earnings taken back from the lock go to the host payout wallet, earnings not posted go back to the payouts contract; returns the same batch until it is recorded as executed or discarded',
		operationId: 'adminSanctionsBlockedPropertyRelease',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: safeTransactionBatchSchema,
	})
	@Audit({
		action: AuditAction.RELEASE_BLOCKED_PROPERTY,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
	})
	release(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@IsOrganizationAuthContext() context: OrganizationAuthContext
	): Promise<SafeTransactionBatch> {
		return this.property.buildRelease(caseId, context.userId);
	}

	@Get(':caseId/blocked-property-batches')
	@ApiOperation({
		summary:
			'List the blocked property batches built for a sanctions case, oldest first',
		operationId: 'adminListSanctionsBlockedPropertyBatches',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: blockedPropertyBatchSchema,
		isArray: true,
	})
	batches(
		@Param('caseId', ParseUUIDPipe) caseId: string
	): Promise<BlockedPropertyBatchDto[]> {
		return this.property.list(caseId);
	}

	@Post(':caseId/blocked-property-batches/:batchId/executed')
	@ApiOperation({
		summary:
			'Record the transaction in which a Safe executed a blocked property batch; the transfers are checked on chain. A recorded release ends the blocked property of the case and drafts the OFAC unblocking report for a licensed case',
		operationId: 'adminRecordSanctionsBlockedPropertyBatch',
	})
	@ApiParam(CASE_PARAM)
	@ApiParam(BATCH_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: blockedPropertyBatchSchema,
	})
	@Audit({
		action: AuditAction.RECORD_BLOCKED_PROPERTY_BATCH,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
		requestMetadata: { batchId: batchTarget },
	})
	recordBatch(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Param('batchId', ParseUUIDPipe) batchId: string,
		@Body({ schema: recordBlockedPropertyBatchSchema })
		input: RecordBlockedPropertyBatchDto
	): Promise<BlockedPropertyBatchDto> {
		return this.property.markExecuted(caseId, batchId, input.transactionHash);
	}

	@Delete(':caseId/blocked-property-batches/:batchId')
	@ApiOperation({
		summary:
			'Discard a blocked property batch that was built but will not be executed, so a new one can be built',
		operationId: 'adminDiscardSanctionsBlockedPropertyBatch',
	})
	@ApiParam(CASE_PARAM)
	@ApiParam(BATCH_PARAM)
	@HttpCode(HttpStatus.NO_CONTENT)
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@Audit({
		action: AuditAction.DISCARD_BLOCKED_PROPERTY_BATCH,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
		requestMetadata: { batchId: batchTarget },
	})
	discardBatch(
		@Param('caseId', ParseUUIDPipe) caseId: string,
		@Param('batchId', ParseUUIDPipe) batchId: string
	): Promise<void> {
		return this.property.discard(caseId, batchId);
	}

	@Post(':caseId/deposit-release')
	@ApiOperation({
		summary:
			"Build the admin Safe batch that allows deposits again from an organization's addresses after its cases closed",
		operationId: 'adminSanctionsDepositRelease',
	})
	@ApiParam(CASE_PARAM)
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: safeTransactionBatchSchema,
	})
	@Audit({
		action: AuditAction.RELEASE_SANCTIONS_DEPOSITS,
		targetType: AuditTarget.SANCTIONS_CASE,
		targetIdFromRequest: caseTarget,
	})
	depositRelease(
		@Param('caseId', ParseUUIDPipe) caseId: string
	): Promise<SafeTransactionBatch> {
		return this.admin.depositRelease(caseId);
	}

	private async decide(
		caseId: string,
		input: CaseDecisionInput,
		context: OrganizationAuthContext
	): Promise<SanctionsCaseDto> {
		await this.cases.decide(caseId, input, context.userId);
		return this.admin.getCase(caseId);
	}
}
