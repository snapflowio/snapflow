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
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Patch,
	Post,
	Put,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request } from 'express';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type AdminHostVerificationDto,
	type AdminHostVerificationPageDto,
	adminHostVerificationPageSchema,
	adminHostVerificationSchema,
	type DecideHostVerificationDto,
	decideHostVerificationSchema,
	type ListAdminHostVerificationsQueryDto,
	listAdminHostVerificationsQuerySchema,
} from '../../marketplace/dto/host-verification.dto';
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
	type BanHardwareDto,
	type BannedHardwarePageDto,
	banHardwareSchema,
	bannedHardwarePageSchema,
	type HardwareBanDto,
	hardwareBanSchema,
	type ListBannedHardwareQueryDto,
	listBannedHardwareQuerySchema,
} from '../dto/banned-hardware.dto';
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
import { BannedHardwareService } from '../services/banned-hardware.service';
import { HostVerificationReviewService } from '../services/host-verification-review.service';
import { MachineTierService } from '../services/machine-tier.service';
import { VerificationReviewService } from '../services/verification-review.service';

@Controller('admin')
@ApiTags(OpenApiTag.ADMIN)
@AllowAuthMethods([AuthMethod.SESSION])
@RequiredSystemRole(SystemRole.ADMIN)
export class AdminVerificationController {
	constructor(
		private readonly tiers: MachineTierService,
		private readonly reviews: VerificationReviewService,
		private readonly hostVerifications: HostVerificationReviewService,
		private readonly bannedHardware: BannedHardwareService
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
		organizationIdFromResult: (result: AdminListingDto) =>
			result.organizationId,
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

	@Get('host-verifications')
	@ApiOperation({
		summary: 'List hosts that asked for, hold or lost the Verified badge',
		operationId: 'listAdminHostVerifications',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminHostVerificationPageSchema,
	})
	listAdminHostVerifications(
		@Query({ schema: listAdminHostVerificationsQuerySchema })
		query: ListAdminHostVerificationsQueryDto
	): Promise<AdminHostVerificationPageDto> {
		return this.hostVerifications.list(query);
	}

	@Put('host-verifications/:organizationId')
	@ApiOperation({
		summary: 'Verify a host after a staff review, or revoke its verification',
		operationId: 'decideAdminHostVerification',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: adminHostVerificationSchema,
	})
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.ORGANIZATION,
		organizationIdFromResult: (result: AdminHostVerificationDto) =>
			result.organizationId,
		targetIdFromRequest: (request: Request) => request.params.organizationId,
		requestMetadata: {
			body: (request: TypedRequest<DecideHostVerificationDto>) => ({
				status: request.body.status,
				kind: request.body.kind,
				note: request.body.note,
			}),
		},
	})
	decideAdminHostVerification(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Param('organizationId', ParseUUIDPipe) organizationId: string,
		@Body({ schema: decideHostVerificationSchema })
		input: DecideHostVerificationDto
	): Promise<AdminHostVerificationDto> {
		return this.hostVerifications.decide(organizationId, input, context.userId);
	}

	@Get('banned-hardware')
	@ApiOperation({
		summary: 'List hardware banned from enrolling again',
		operationId: 'listBannedHardware',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: bannedHardwarePageSchema,
	})
	listBannedHardware(
		@Query({ schema: listBannedHardwareQuerySchema })
		query: ListBannedHardwareQueryDto
	): Promise<BannedHardwarePageDto> {
		return this.bannedHardware.list(query);
	}

	@Post('banned-hardware')
	@ApiOperation({
		summary:
			'Ban the hardware of the machine behind an abuse case or verification review',
		operationId: 'banHardware',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: hardwareBanSchema })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.MACHINE,
		targetIdFromResult: (result: HardwareBanDto) => result.machineId,
		requestMetadata: {
			body: (request: TypedRequest<BanHardwareDto>) => ({
				source: request.body.source,
				sourceId: request.body.sourceId,
				reason: request.body.reason,
			}),
		},
	})
	banHardware(
		@IsOrganizationAuthContext() context: OrganizationAuthContext,
		@Body({ schema: banHardwareSchema }) input: BanHardwareDto
	): Promise<HardwareBanDto> {
		return this.bannedHardware.ban(input, context.userId);
	}

	@Delete('banned-hardware/:bannedHardwareId')
	@ApiOperation({
		summary: 'Lift the ban on one hardware identifier',
		operationId: 'liftHardwareBan',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Ban lifted',
	})
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.MACHINE,
		targetIdFromRequest: (request: Request) => request.params.bannedHardwareId,
	})
	liftHardwareBan(
		@Param('bannedHardwareId', ParseUUIDPipe) bannedHardwareId: string
	): Promise<void> {
		return this.bannedHardware.lift(bannedHardwareId);
	}
}
