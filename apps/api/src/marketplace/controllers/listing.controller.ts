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
	ParseUUIDPipe,
	Query,
	Req,
} from '@nestjs/common';
import {
	ApiBearerAuth,
	ApiOperation,
	ApiResponse,
	ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type HostProfileDto,
	hostProfileSchema,
} from '../dto/host-profile.dto';
import {
	type ListingPageDto,
	listingPageSchema,
	type MachineDetailDto,
	machineDetailSchema,
} from '../dto/machine.dto';
import {
	type ListListingsQueryDto,
	listListingsQuerySchema,
	type MachineShapeQueryDto,
	machineShapeQuerySchema,
} from '../dto/machine-browse-query.dto';
import { HostProfileService } from '../services/host-profile.service';
import { MachineBrowseService } from '../services/machine-browse.service';

@Controller('listings')
@ApiTags(OpenApiTag.LISTINGS)
@ApiBearerAuth()
export class ListingController {
	constructor(
		private readonly browse: MachineBrowseService,
		private readonly hostProfiles: HostProfileService
	) {}

	@Get()
	@ApiOperation({
		summary: 'Browse machines priced all-in for a sandbox shape',
		operationId: 'listListings',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: listingPageSchema })
	listListings(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Query({ schema: listListingsQuerySchema }) query: ListListingsQueryDto,
		@Req() request: Request
	): Promise<ListingPageDto> {
		return this.browse.list(query, context.organizationId, request.ip);
	}

	@Get(':machineId')
	@ApiOperation({
		summary: 'Get a machine with its measured specs and price breakdown',
		operationId: 'getListing',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: machineDetailSchema })
	getListing(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('machineId', ParseUUIDPipe) machineId: string,
		@Query({ schema: machineShapeQuerySchema }) query: MachineShapeQueryDto
	): Promise<MachineDetailDto> {
		return this.browse.get(machineId, query, context.organizationId);
	}

	@Get(':machineId/host')
	@ApiOperation({
		summary:
			'Get the profile of the host of a listing, with the stats of its publicly listed machines',
		operationId: 'getListingHost',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hostProfileSchema })
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description: 'There is no such listing for the organization',
	})
	getListingHost(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('machineId', ParseUUIDPipe) machineId: string
	): Promise<HostProfileDto> {
		return this.hostProfiles.forListing(machineId, context.organizationId);
	}
}
