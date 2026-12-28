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
	Patch,
	Post,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import {
	Audit,
	type TypedRequest,
} from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { ContractEndedAccess } from '../../organization/decorators/contract-ended-access.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type CreateDestinationDto,
	createDestinationSchema,
	type DeleteDestinationQueryDto,
	type DestinationDto,
	type DestinationEncryptionKeyDto,
	deleteDestinationQuerySchema,
	destinationEncryptionKeySchema,
	destinationSchema,
	type TestDestinationDto,
	testDestinationSchema,
	toDestinationDto,
	type UpdateDestinationDto,
	updateDestinationSchema,
} from '../dto/destination.dto';
import { DestinationAccessGuard } from '../guards/destination-access.guard';
import { DestinationService } from '../services/destination.service';

function destinationAuditBody({
	body,
}: TypedRequest<Partial<CreateDestinationDto>>) {
	return {
		name: body?.name,
		endpoint: body?.endpoint,
		region: body?.region,
		bucket: body?.bucket,
		encryptionEnabled: body?.encryptionEnabled,
	};
}

@Controller('destinations')
@ApiTags(OpenApiTag.DESTINATIONS)
@ApiErrorResponse()
export class DestinationController {
	constructor(private readonly destinations: DestinationService) {}

	@Get()
	@ApiOperation({
		summary: 'List destinations',
		description:
			'Lists the S3-compatible buckets backups are written to, newest first. Keys are never returned.',
		operationId: 'listDestinations',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: destinationSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ destinations: ['read'] })
	@ContractEndedAccess()
	async listDestinations(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<DestinationDto[]> {
		const destinations = await this.destinations.list(
			authContext.organizationId
		);
		return destinations.map(toDestinationDto);
	}

	@Post()
	@ApiOperation({
		summary: 'Create a destination',
		description:
			'Checks that the keys can list, write and delete in the bucket, then stores the destination. With encryption and no key given, Snapflow generates one.',
		operationId: 'createDestination',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: destinationSchema,
	})
	@RequiredOrganizationPermissions({ destinations: ['write'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.DESTINATION,
		targetIdFromResult: (result: DestinationDto) => result?.id,
		requestMetadata: { body: destinationAuditBody },
	})
	async createDestination(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createDestinationSchema }) input: CreateDestinationDto
	): Promise<DestinationDto> {
		return toDestinationDto(
			await this.destinations.create(authContext.organizationId, input)
		);
	}

	@Post('test')
	@ApiOperation({
		summary: 'Test a connection',
		description:
			'Lists the bucket, then writes and deletes an empty test object with the given keys. Nothing is stored.',
		operationId: 'testDestination',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequiredOrganizationPermissions({ destinations: ['write'] })
	testDestination(
		@Body({ schema: testDestinationSchema }) input: TestDestinationDto
	): Promise<void> {
		return this.destinations.test(input);
	}

	@Get(':destinationId')
	@ApiOperation({ summary: 'Get a destination', operationId: 'getDestination' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: destinationSchema })
	@UseGuards(DestinationAccessGuard)
	@RequiredOrganizationPermissions({ destinations: ['read'] })
	@ContractEndedAccess()
	async getDestination(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('destinationId') destinationId: string
	): Promise<DestinationDto> {
		return toDestinationDto(
			await this.destinations.findOne(authContext.organizationId, destinationId)
		);
	}

	@Post(':destinationId/test')
	@ApiOperation({
		summary: 'Test a stored destination',
		description:
			'Lists the bucket, then writes and deletes an empty test object with the stored keys.',
		operationId: 'testStoredDestination',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@UseGuards(DestinationAccessGuard)
	@RequiredOrganizationPermissions({ destinations: ['read'] })
	testStoredDestination(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('destinationId') destinationId: string
	): Promise<void> {
		return this.destinations.testStored(
			authContext.organizationId,
			destinationId
		);
	}

	@Get(':destinationId/encryption-key')
	@ApiOperation({
		summary: 'Reveal the encryption key of a destination',
		description:
			'Returns the age identity that decrypts the backups, so a copy can be kept outside Snapflow. Deleting the destination deletes the key. Every call is recorded in the audit log.',
		operationId: 'getDestinationEncryptionKey',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: destinationEncryptionKeySchema,
	})
	@UseGuards(DestinationAccessGuard)
	@RequiredOrganizationPermissions({ destinations: ['write'] })
	@ContractEndedAccess()
	@RequireFreshSession()
	@Audit({
		action: AuditAction.REVEAL_CREDENTIALS,
		targetType: AuditTarget.DESTINATION,
		targetIdFromRequest: (request) => request.params.destinationId,
	})
	async getDestinationEncryptionKey(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('destinationId') destinationId: string
	): Promise<DestinationEncryptionKeyDto> {
		return {
			encryptionKey: await this.destinations.encryptionKey(
				authContext.organizationId,
				destinationId
			),
		};
	}

	@Patch(':destinationId')
	@ApiOperation({
		summary: 'Update a destination',
		description:
			'Checks the connection again when the endpoint, region, bucket or keys change. The encryption key cannot be replaced.',
		operationId: 'updateDestination',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: destinationSchema })
	@UseGuards(DestinationAccessGuard)
	@RequiredOrganizationPermissions({ destinations: ['write'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.DESTINATION,
		targetIdFromRequest: (request) => request.params.destinationId,
		requestMetadata: { body: destinationAuditBody },
	})
	async updateDestination(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('destinationId') destinationId: string,
		@Body({ schema: updateDestinationSchema }) input: UpdateDestinationDto
	): Promise<DestinationDto> {
		return toDestinationDto(
			await this.destinations.update(
				authContext.organizationId,
				destinationId,
				input
			)
		);
	}

	@Delete(':destinationId')
	@ApiOperation({
		summary: 'Delete a destination',
		description:
			'Deletes the destination, its keys and its encryption key; files in the bucket stay. Fails while backups use it or files of deleted backups are still being removed.',
		operationId: 'deleteDestination',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Destination deleted',
	})
	@UseGuards(DestinationAccessGuard)
	@RequiredOrganizationPermissions({ destinations: ['delete'] })
	@RequireFreshSession({ allowApiKeys: true })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.DESTINATION,
		targetIdFromRequest: (request) => request.params.destinationId,
	})
	deleteDestination(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('destinationId') destinationId: string,
		@Query({ schema: deleteDestinationQuerySchema })
		query: DeleteDestinationQueryDto
	): Promise<void> {
		return this.destinations.remove(
			authContext.organizationId,
			destinationId,
			query.abandonFileDeletion
		);
	}
}
