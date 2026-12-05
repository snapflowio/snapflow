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
	ParseUUIDPipe,
	Patch,
	Post,
	Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { AuditAction } from '../../audit/enums/audit-action.enum';
import { AuditTarget } from '../../audit/enums/audit-target.enum';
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
	type AdminListingDto,
	type AdminListingPageDto,
	adminListingPageSchema,
	adminListingSchema,
	type ListAdminListingsQueryDto,
	listAdminListingsQuerySchema,
	type UpdateAdminMachineTierDto,
	updateAdminMachineTierSchema,
} from '../dto/admin-machine-tier.dto';
import {
	type ListVerificationReviewsQueryDto,
	listVerificationReviewsQuerySchema,
	type ResolveVerificationReviewDto,
	resolveVerificationReviewSchema,
	toVerificationReviewDto,
	type VerificationReviewDto,
	type VerificationReviewPageDto,
	verificationReviewPageSchema,
	verificationReviewSchema,
} from '../dto/verification-review.dto';
import { MachineTierService } from '../services/machine-tier.service';
import { VerificationReviewService } from '../services/verification-review.service';

@Controller('admin')
@ApiTags(OpenApiTag.ADMIN)
@ApiBearerAuth()
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminVerificationController {
	constructor(
		private readonly tiers: MachineTierService,
		private readonly reviews: VerificationReviewService
	) {}

	@Get('listings')
	@ApiOperation({
		summary: 'List machines with their verification tier',
		operationId: 'listAdminListings',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminListingPageSchema,
	})
	listAdminListings(
		@Query({ schema: listAdminListingsQuerySchema })
		query: ListAdminListingsQueryDto
	): Promise<AdminListingPageDto> {
		return this.tiers.listAdmin(query);
	}

	@Patch('machines/:machineId/tier')
	@ApiOperation({
		summary: 'Cap the tier of a machine or approve it as a datacenter',
		operationId: 'updateAdminMachineTier',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: adminListingSchema })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request: Request) => request.params.machineId,
		requestMetadata: {
			body: (request: TypedRequest<UpdateAdminMachineTierDto>) => ({
				tierCap: request.body.tierCap,
				datacenterApproved: request.body.datacenterApproved,
				reason: request.body.reason,
			}),
		},
	})
	async updateAdminMachineTier(
		@Param('machineId', ParseUUIDPipe) machineId: string,
		@Body({ schema: updateAdminMachineTierSchema })
		input: UpdateAdminMachineTierDto
	): Promise<AdminListingDto> {
		const [listing] = await this.tiers.adminListings([
			await this.tiers.updateAdminTier(machineId, input),
		]);
		return listing;
	}

	@Get('verification/reviews')
	@ApiOperation({
		summary: 'List machine verification reviews',
		operationId: 'listVerificationReviews',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: verificationReviewPageSchema,
	})
	listVerificationReviews(
		@Query({ schema: listVerificationReviewsQuerySchema })
		query: ListVerificationReviewsQueryDto
	): Promise<VerificationReviewPageDto> {
		return this.reviews.list(query);
	}

	@Post('verification/reviews/:reviewId/resolution')
	@HttpCode(HttpStatus.OK)
	@ApiOperation({
		summary: 'Clear a verification review, forfeit held earnings or delist',
		operationId: 'resolveVerificationReview',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: verificationReviewSchema,
	})
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request: Request) => request.params.reviewId,
		requestMetadata: {
			body: (request: TypedRequest<ResolveVerificationReviewDto>) => ({
				outcome: request.body.outcome,
				reason: request.body.reason,
			}),
		},
	})
	async resolveVerificationReview(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('reviewId', ParseUUIDPipe) reviewId: string,
		@Body({ schema: resolveVerificationReviewSchema })
		input: ResolveVerificationReviewDto
	): Promise<VerificationReviewDto> {
		return toVerificationReviewDto(
			await this.reviews.resolve(reviewId, input, context.userId)
		);
	}
}
