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
	Headers,
	HttpCode,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Post,
	Put,
	Query,
	Res,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiHeader,
	ApiOperation,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import {
	type CursorPageQuery,
	cursorPageQuerySchema,
} from '@snapflow/schemas/common/schemas/cursor-page-query.schema';
import type { Request, Response } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { parseRequiredResourceVersion } from '../../infra/database/utils/resource-version.util';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MARKETPLACE_ROUTE } from '../constants/marketplace.constants';
import {
	type HostMachineDto,
	type HostMachineListingDto,
	type HostMachinePageDto,
	hostMachineListingSchema,
	hostMachinePageSchema,
	hostMachineSchema,
	toHostMachineListingDto,
	type UpdateMachineListingDto,
	updateMachineListingSchema,
} from '../dto/host-machine.dto';
import {
	type MachineMarketDto,
	machineMarketSchema,
} from '../dto/machine-market.dto';
import {
	type CreatePriceCardDto,
	createPriceCardSchema,
	type PriceCardDto,
	type PriceCardPageDto,
	priceCardPageSchema,
	priceCardSchema,
	toPriceCardDto,
} from '../dto/price-card.dto';
import { HostMachineService } from '../services/host-machine.service';
import { MachineListingService } from '../services/machine-listing.service';
import { PriceCardService } from '../services/price-card.service';

const IDEMPOTENCY_REPLAYED = 'true';
const MACHINE_TARGET = (request: Request) => request.params.machineId;

@Controller(MARKETPLACE_ROUTE.HOST_MACHINES)
@ApiTags(OpenApiTag.MACHINES)
@ApiBearerAuth()
export class HostMachineController {
	constructor(
		private readonly hostMachines: HostMachineService,
		private readonly listings: MachineListingService,
		private readonly priceCards: PriceCardService,
		private readonly idempotency: ApiIdempotentRequestService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List the machines the organization hosts',
		operationId: 'listHostMachines',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostMachinePageSchema,
	})
	@RequiredOrganizationPermissions({ listings: ['read'] })
	listHostMachines(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<HostMachinePageDto> {
		return this.hostMachines.list(
			context.organizationId,
			query.limit,
			query.cursor
		);
	}

	@Get(':machineId')
	@ApiOperation({
		summary: 'Get a machine the organization hosts',
		operationId: 'getHostMachine',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hostMachineSchema })
	@RequiredOrganizationPermissions({ listings: ['read'] })
	getHostMachine(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('machineId', ParseUUIDPipe) machineId: string
	): Promise<HostMachineDto> {
		return this.hostMachines.get(context.organizationId, machineId);
	}

	@Put(':machineId/listing')
	@ApiOperation({
		summary: 'Change the listing state and visibility of a machine',
		operationId: 'updateMachineListing',
	})
	@ApiHeader({
		...CustomHeaders.IF_MATCH,
		description: 'The listing version the change is based on',
		required: true,
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: hostMachineListingSchema,
	})
	@RequiredOrganizationPermissions({ listings: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: MACHINE_TARGET,
		requestMetadata: {
			body: (request: TypedRequest<UpdateMachineListingDto>) => ({
				state: request.body.state,
				visibility: request.body.visibility,
			}),
		},
	})
	async updateMachineListing(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('machineId', ParseUUIDPipe) machineId: string,
		@Headers(CustomHeaders.IF_MATCH.name) ifMatch: string | undefined,
		@Body({ schema: updateMachineListingSchema }) input: UpdateMachineListingDto
	): Promise<HostMachineListingDto> {
		const listing = await this.listings.update(
			context.organizationId,
			machineId,
			parseRequiredResourceVersion(ifMatch),
			input
		);
		return toHostMachineListingDto(listing);
	}

	@Get(':machineId/price-cards')
	@ApiOperation({
		summary: 'List the immutable price cards of a machine',
		operationId: 'listMachinePriceCards',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: priceCardPageSchema,
	})
	@RequiredOrganizationPermissions({ listings: ['read'] })
	listMachinePriceCards(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('machineId', ParseUUIDPipe) machineId: string,
		@Query({ schema: cursorPageQuerySchema }) query: CursorPageQuery
	): Promise<PriceCardPageDto> {
		return this.priceCards.list(
			context.organizationId,
			machineId,
			query.limit,
			query.cursor
		);
	}

	@Post(':machineId/price-cards')
	@HttpCode(HttpStatus.CREATED)
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@ApiOperation({
		summary: 'Publish a new machine price and make it current',
		operationId: 'createMachinePriceCard',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: priceCardSchema,
	})
	@ApiResponse({
		status: HttpStatus.BAD_REQUEST,
		description: 'The GPU rate does not match whether the machine has GPUs',
	})
	@RequiredOrganizationPermissions({ listings: ['write'] })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: MACHINE_TARGET,
		requestMetadata: {
			body: (request: TypedRequest<CreatePriceCardDto>) => ({
				...request.body,
			}),
		},
		resultMetadata: {
			priceCardId: (result: PriceCardDto) => result.id,
			version: (result: PriceCardDto) => result.version,
		},
	})
	async createMachinePriceCard(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('machineId', ParseUUIDPipe) machineId: string,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createPriceCardSchema }) input: CreatePriceCardDto,
		@Res({ passthrough: true }) response: Response
	): Promise<PriceCardDto> {
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: context.organizationId,
				principal: context.principal,
				method: 'POST',
				routeTemplate: MARKETPLACE_ROUTE.MACHINE_PRICE_CARDS,
				fingerprintInput: { machineId, ...input },
			},
			async (manager) => ({
				body: toPriceCardDto(
					await this.priceCards.create(
						manager,
						context.organizationId,
						machineId,
						input,
						context.userId
					)
				),
				status: HttpStatus.CREATED,
				resource: { type: AuditTarget.MACHINE, id: machineId },
			})
		);
		if (result.replayed) {
			response.setHeader(
				CustomHeaders.IDEMPOTENCY_REPLAYED.name,
				IDEMPOTENCY_REPLAYED
			);
		}
		return result.body;
	}

	@Get(':machineId/market')
	@ApiOperation({
		summary:
			'Get what comparable public listings ask for each rate, how full the machine class is and the Snapflow markup',
		operationId: 'getMachineMarket',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineMarketSchema })
	@RequiredOrganizationPermissions({ listings: ['read'] })
	getMachineMarket(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('machineId', ParseUUIDPipe) machineId: string
	): Promise<MachineMarketDto> {
		return this.hostMachines.market(context.organizationId, machineId);
	}
}
