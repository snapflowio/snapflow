/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	BadRequestException,
	Body,
	Controller,
	Headers,
	HttpStatus,
	Post,
	Req,
	Res,
} from '@nestjs/common';
import { ApiHeader, ApiOperation, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import type { Request, Response } from 'express';
import {
	Audit,
	MASKED_AUDIT_VALUE,
	TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { CustomHeaders } from '../../common/constants/header.constants';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { apiError } from '../../common/utils/error/api-error.util';
import { ApiIdempotentRequestService } from '../../idempotency/services/api-idempotent-request.service';
import { markIdempotentReplay } from '../../idempotency/utils/idempotency-replay.util';
import { ThrottlerScope } from '../../infra/rate-limit/decorators/throttler-scope.decorator';
import { RequireImmediatePerformance } from '../../legal/decorators/consumer-declaration.decorator';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import {
	RequiredAnyOrganizationPermissions,
	RequiredOrganizationPermissions,
} from '../../organization/decorators/required-organization-permissions.decorator';
import { VolumeAccessService } from '../../volume/services/volume-access.service';
import {
	machineUnavailableErrorSchema,
	priceChangedErrorSchema,
} from '../../workload/dto/placement-error.dto';
import {
	type QuoteDto,
	type QuoteRequestDto,
	quoteRequestSchema,
	quoteSchema,
} from '../../workload/dto/quote.dto';
import { WorkloadQuoteService } from '../../workload/services/admission/workload-quote.service';
import { ApiPaymentRequiredResponse } from '../decorators/api-payment-required-response.decorator';
import { ApiPlacementConflictResponse } from '../decorators/api-placement-conflict-response.decorator';
import {
	type CreateSandboxDto,
	createSandboxSchema,
} from '../dto/create-sandbox.dto';
import {
	type SandboxDto,
	sandboxSchema,
	toSandboxDto,
} from '../dto/sandbox.dto';
import { SandboxErrorCode } from '../enums/sandbox-error-code.enum';
import { SandboxCreateService } from '../services/lifecycle/sandbox-create.service';

@Controller('sandbox')
@ApiTags(OpenApiTag.SANDBOXES)
@ApiErrorResponse()
export class SandboxCreationController {
	constructor(
		private readonly quotes: WorkloadQuoteService,
		private readonly creates: SandboxCreateService,
		private readonly idempotency: ApiIdempotentRequestService,
		private readonly volumeAccess: VolumeAccessService
	) {}

	@Post('quotes')
	@ApiOperation({
		summary: 'Quote a sandbox against current eligible machine offers',
		description:
			'The quote is an expiring estimate and does not reserve a machine. The placement authorization records the accepted immutable rate.',
		operationId: 'quoteSandbox',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: quoteSchema })
	@RequiredAnyOrganizationPermissions({
		sandboxes: ['read', 'write', 'delete'],
	})
	quoteSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: quoteRequestSchema })
		request: QuoteRequestDto,
		@Req() httpRequest: Request
	): Promise<QuoteDto> {
		return this.quotes.quote(
			request,
			authContext.organizationId,
			httpRequest.ip
		);
	}

	@Post()
	@ApiHeader(CustomHeaders.IDEMPOTENCY_KEY)
	@SkipThrottle({ authenticated: true })
	@ThrottlerScope('sandbox-create')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Create a new sandbox',
		description:
			'Accepts the sandbox and returns it immediately, usually before it has started. Call awaitSandboxStateChange or getSandbox until its state is started. Errors carry a stable code: workload_quota_exceeded or workload_resource_limit_exceeded when a limit is hit, snapshot_disk_too_small when the requested disk cannot hold the snapshot, gpu_type_not_allowed when the organization may not use the GPU type, no_available_machine or machine_unavailable when no listing can take it, insufficient_credit when the escrow balance is too low, and environment_machine_full or environment_machine_unavailable when the sandbox joins the network of an environment whose machine cannot take it.',
		operationId: 'createSandbox',
	})
	@RequireImmediatePerformance()
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		description: 'Sandbox creation was durably accepted.',
		schema: sandboxSchema,
	})
	@ApiPlacementConflictResponse(
		machineUnavailableErrorSchema,
		priceChangedErrorSchema
	)
	@ApiPaymentRequiredResponse()
	@RequiredOrganizationPermissions({ sandboxes: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.SANDBOX,
		targetIdFromResult: (result: SandboxDto) => result?.id,
		requestMetadata: {
			body: (req: TypedRequest<CreateSandboxDto>) => ({
				name: req.body?.name,
				environmentId: req.body?.environmentId,
				joinEnvironmentNetwork: req.body?.joinEnvironmentNetwork,
				mode: req.body?.mode,
				snapshot: req.body?.snapshot,
				user: req.body?.user,
				env: req.body?.env
					? Object.fromEntries(
							Object.keys(req.body?.env).map((key) => [key, MASKED_AUDIT_VALUE])
						)
					: undefined,
				secretEnv: req.body?.secretEnv?.map((binding) => ({
					name: binding.name,
					secretId: binding.secretId,
					version: binding.version,
				})),
				labels: req.body?.labels,
				placement: req.body?.placement,
				cpu: req.body?.cpu,
				gpu: req.body?.gpu,
				gpuType: req.body?.gpuType,
				memory: req.body?.memory,
				disk: req.body?.disk,
				autoStopInterval: req.body?.autoStopInterval,
				autoArchiveInterval: req.body?.autoArchiveInterval,
				autoDeleteInterval: req.body?.autoDeleteInterval,
				volumes: req.body?.volumes,
				buildInfo: req.body?.buildInfo,
				networkBlockAll: req.body?.networkBlockAll,
				networkAllowList: req.body?.networkAllowList,
				domainAllowList: req.body?.domainAllowList,
				egressBandwidthBps: req.body?.egressBandwidthBps,
			}),
		},
	})
	async createSandbox(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Headers(CustomHeaders.IDEMPOTENCY_KEY.name) key: string,
		@Body({ schema: createSandboxSchema }) createSandboxDto: CreateSandboxDto,
		@Req() request: Request,
		@Res({ passthrough: true }) response: Response
	): Promise<SandboxDto> {
		this.validateCreateVariant(createSandboxDto);
		await this.volumeAccess.assertMountable(
			authContext,
			createSandboxDto.volumes?.map(({ volumeId }) => volumeId) ?? []
		);
		const creation = await this.creates.authorize(
			authContext,
			createSandboxDto,
			request.ip
		);
		const result = await this.idempotency.execute(
			{
				key,
				organizationId: authContext.organizationId,
				principal: authContext.principal,
				method: 'POST',
				routeTemplate: '/sandbox',
				fingerprintInput: createSandboxDto,
			},
			async (manager) => {
				const sandbox = await this.creates.create(
					manager,
					authContext,
					creation
				);
				return {
					body: toSandboxDto(sandbox),
					status: HttpStatus.ACCEPTED,
					resource: { type: AuditTarget.SANDBOX, id: sandbox.id },
				};
			}
		);
		markIdempotentReplay(response, result.replayed);
		return result.body;
	}

	private validateCreateVariant(createSandboxDto: CreateSandboxDto): void {
		if (createSandboxDto.buildInfo) {
			if (createSandboxDto.snapshot) {
				throw new BadRequestException(
					apiError(
						SandboxErrorCode.SOURCE_INVALID,
						'Send either a snapshot or build info, not both. Remove the snapshot to build from build info.'
					)
				);
			}
			return;
		}
		if (createSandboxDto.gpuType) {
			throw new BadRequestException(
				apiError(
					SandboxErrorCode.SOURCE_INVALID,
					'A sandbox created from a snapshot uses the GPU type of the snapshot. Remove the GPU type from the request.'
				)
			);
		}
	}
}
