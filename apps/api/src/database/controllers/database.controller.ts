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
	Put,
	Query,
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { EnvVarAccessService } from '../../auth/services/env-var-access.service';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { ApiErrorResponse } from '../../common/decorators/api-error-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import {
	type DeploymentDto,
	deploymentSchema,
	toDeploymentDto,
} from '../../deployment/dto/deployment.dto';
import { credentialOrigin } from '../../deployment/utils/deployment-origin.util';
import { RequireImmediatePerformance } from '../../legal/decorators/consumer-declaration.decorator';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { MemberAccessService } from '../../organization/services/member-access.service';
import {
	type DeleteServiceQueryDto,
	deleteServiceQuerySchema,
} from '../../service/dto/service.dto';
import { ServiceDeletionService } from '../../service/services/actions/service-deletion.service';
import { ServiceTagService } from '../../service/services/configuration/service-tag.service';
import {
	toVolumeDto,
	type VolumeDto,
	volumeSchema,
} from '../../volume/dto/volume.dto';
import { VolumeAccessService } from '../../volume/services/volume-access.service';
import {
	type ChangeDatabasePasswordDto,
	type ChangeDatabaseVolumeDto,
	type CreateDatabaseDto,
	changeDatabasePasswordSchema,
	changeDatabaseVolumeSchema,
	createDatabaseSchema,
	type DatabaseCredentialsDto,
	type DatabaseDto,
	databaseCredentialsSchema,
	databaseSchema,
	type RebuildDatabaseDto,
	rebuildDatabaseSchema,
	type SaveDatabaseEnvironmentDto,
	type SaveDatabaseExternalPortDto,
	saveDatabaseEnvironmentSchema,
	saveDatabaseExternalPortSchema,
	toDatabaseDto,
	type UpdateDatabaseDto,
	updateDatabaseSchema,
} from '../dto/database.dto';
import { DatabaseAccessGuard } from '../guards/database-access.guard';
import {
	type DatabaseRecord,
	DatabaseService,
} from '../services/database.service';
import { DatabaseCredentialService } from '../services/database-credential.service';
import { DatabaseDataService } from '../services/database-data.service';
import { DatabaseExternalPortService } from '../services/database-external-port.service';
import { DatabasePasswordService } from '../services/database-password.service';
import { DatabaseTlsService } from '../services/database-tls.service';

const auditDatabase = (action: AuditAction) =>
	Audit({
		action,
		targetType: AuditTarget.DATABASE,
		targetIdFromRequest: (request) => request.params.databaseId,
	});

@Controller('databases')
@ApiTags(OpenApiTag.SERVICES)
@ApiErrorResponse()
export class DatabaseController {
	constructor(
		private readonly databases: DatabaseService,
		private readonly credentials: DatabaseCredentialService,
		private readonly externalPorts: DatabaseExternalPortService,
		private readonly passwords: DatabasePasswordService,
		private readonly data: DatabaseDataService,
		private readonly volumeAccess: VolumeAccessService,
		private readonly deletion: ServiceDeletionService,
		private readonly tags: ServiceTagService,
		private readonly memberAccess: MemberAccessService,
		private readonly envVars: EnvVarAccessService,
		private readonly tls: DatabaseTlsService
	) {}

	@Post()
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Create a database',
		description:
			'Creates a database in an environment with generated credentials and a data volume; deploy it to start it.',
		operationId: 'createDatabase',
	})
	@RequireImmediatePerformance()
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: databaseSchema })
	@RequiredOrganizationPermissions({ services: ['write'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.DATABASE,
		targetIdFromResult: (result: DatabaseDto) => result.id,
	})
	async createDatabase(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: createDatabaseSchema }) input: CreateDatabaseDto
	): Promise<DatabaseDto> {
		return this.present(
			authContext,
			await this.databases.create(
				authContext.organizationId,
				authContext.userId,
				input,
				await this.memberAccess.scopeOf(authContext)
			)
		);
	}

	@Get(':databaseId')
	@ApiOperation({ summary: 'Get a database', operationId: 'getDatabase' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: databaseSchema })
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'] })
	async getDatabase(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string
	): Promise<DatabaseDto> {
		return this.present(
			authContext,
			await this.databases.findOne(authContext.organizationId, databaseId)
		);
	}

	@Patch(':databaseId')
	@ApiOperation({
		summary: 'Update a database',
		description:
			'Changes the name, image, resources, runtime settings and deploy target. The app name, database name and user never change.',
		operationId: 'updateDatabase',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: databaseSchema })
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@auditDatabase(AuditAction.UPDATE)
	async updateDatabase(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string,
		@Body({ schema: updateDatabaseSchema }) input: UpdateDatabaseDto
	): Promise<DatabaseDto> {
		return this.present(
			authContext,
			await this.databases.update(authContext.organizationId, databaseId, input)
		);
	}

	@Delete(':databaseId')
	@ApiOperation({
		summary: 'Delete a database',
		description:
			'Stops and removes the database with its workloads and deployments. The data volume is kept as a detached volume unless deleteVolumes is set, and the files of its backups stay in their destinations unless deleteBackupFiles is set.',
		operationId: 'deleteDatabase',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Database deleted',
	})
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['delete'] })
	@auditDatabase(AuditAction.DELETE)
	deleteDatabase(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string,
		@Query({ schema: deleteServiceQuerySchema }) query: DeleteServiceQueryDto
	): Promise<void> {
		return this.deletion.remove(authContext.organizationId, databaseId, query);
	}

	@Get(':databaseId/credentials')
	@ApiOperation({
		summary: 'Reveal the credentials of a database',
		description:
			'Returns the passwords, the internal and external connection URLs and, while TLS is on, the CA certificate that verifies the server. Every call is recorded in the audit log.',
		operationId: 'getDatabaseCredentials',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: databaseCredentialsSchema,
	})
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'], env_vars: ['read'] })
	@auditDatabase(AuditAction.REVEAL_CREDENTIALS)
	async getDatabaseCredentials(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string
	): Promise<DatabaseCredentialsDto> {
		const record = await this.databases.findOne(
			authContext.organizationId,
			databaseId
		);
		return this.credentials.describe(
			record,
			await this.externalPorts.endpoint(record),
			await this.tls.certificateAuthority(record)
		);
	}

	@Put(':databaseId/environment')
	@ApiOperation({
		summary: 'Save the environment of a database',
		description: 'Replaces the additional variables of the database container.',
		operationId: 'saveDatabaseEnvironment',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: databaseSchema })
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'], env_vars: ['write'] })
	@auditDatabase(AuditAction.UPDATE)
	async saveEnvironment(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string,
		@Body({ schema: saveDatabaseEnvironmentSchema })
		input: SaveDatabaseEnvironmentDto
	): Promise<DatabaseDto> {
		const saved = this.databases.environment(
			await this.databases.findOne(authContext.organizationId, databaseId)
		);
		await this.envVars.assertSecretsUsable(authContext, [saved], [input.env]);
		return this.present(
			authContext,
			await this.databases.saveEnvironment(
				authContext.organizationId,
				databaseId,
				input
			)
		);
	}

	@Put(':databaseId/external-port')
	@ApiOperation({
		summary: 'Open or close the public port of a database',
		description:
			'Exposes the database on a reserved public port, or closes it with null. Applies to the running database without a deploy.',
		operationId: 'saveDatabaseExternalPort',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: databaseSchema })
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'] })
	@auditDatabase(AuditAction.UPDATE)
	async saveExternalPort(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string,
		@Body({ schema: saveDatabaseExternalPortSchema })
		input: SaveDatabaseExternalPortDto
	): Promise<DatabaseDto> {
		const record = await this.databases.findOne(
			authContext.organizationId,
			databaseId
		);
		await this.externalPorts.save(record, input.externalPort);
		return this.present(authContext, record);
	}

	@Post(':databaseId/change-password')
	@ApiOperation({
		summary: 'Change a database password',
		description:
			'Changes the password inside the running database and stores it. Redis and libSQL restart to apply it. A change the database could not confirm stays pending and is settled in the background.',
		operationId: 'changeDatabasePassword',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Password changed',
	})
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write'], env_vars: ['write'] })
	@auditDatabase(AuditAction.CHANGE_PASSWORD)
	changePassword(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string,
		@Body({ schema: changeDatabasePasswordSchema })
		input: ChangeDatabasePasswordDto
	): Promise<void> {
		return this.passwords.change(authContext.organizationId, databaseId, input);
	}

	@Post(':databaseId/rebuild')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Rebuild a database without its data',
		description:
			'Stops the database, detaches its data volume and deploys it again with an empty one. The old volume is kept unless deleteVolume is set.',
		operationId: 'rebuildDatabase',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentSchema })
	@RequireFreshSession({ allowApiKeys: true })
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['delete', 'deploy'] })
	@auditDatabase(AuditAction.REBUILD)
	async rebuildDatabase(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string,
		@Body({ schema: rebuildDatabaseSchema }) input: RebuildDatabaseDto
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.data.rebuild(
				authContext.organizationId,
				databaseId,
				input,
				credentialOrigin(authContext.credential)
			)
		);
	}

	@Get(':databaseId/usable-volumes')
	@ApiOperation({
		summary: 'List the volumes a database can use',
		description:
			'Lists the detached volumes that hold the data of a database of the same engine, newest first.',
		operationId: 'listUsableDatabaseVolumes',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: volumeSchema,
		isArray: true,
	})
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['read'], volumes: ['read'] })
	async listUsableDatabaseVolumes(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string
	): Promise<VolumeDto[]> {
		const volumes = await this.data.listUsable(
			authContext.organizationId,
			databaseId,
			await this.volumeAccess.visible(authContext)
		);
		return volumes.map(toVolumeDto);
	}

	@Put(':databaseId/data-volume')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Change the data volume of a database',
		description:
			'Stops the database and deploys it again on a detached volume that holds the data of a database of the same engine. The current volume is kept as a detached volume. The user names and passwords inside the data must match the ones of this database.',
		operationId: 'changeDatabaseVolume',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: deploymentSchema })
	@UseGuards(DatabaseAccessGuard)
	@RequiredOrganizationPermissions({ services: ['write', 'deploy'] })
	@auditDatabase(AuditAction.UPDATE)
	async changeDatabaseVolume(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('databaseId') databaseId: string,
		@Body({ schema: changeDatabaseVolumeSchema }) input: ChangeDatabaseVolumeDto
	): Promise<DeploymentDto> {
		await this.volumeAccess.assertMountable(authContext, [input.volumeId]);
		return toDeploymentDto(
			await this.data.changeVolume(
				authContext.organizationId,
				databaseId,
				input,
				credentialOrigin(authContext.credential)
			)
		);
	}

	private async present(
		authContext: OrganizationAuthContext,
		record: DatabaseRecord
	): Promise<DatabaseDto> {
		const port = await this.externalPorts.find(record);
		return this.envVars.redact(
			authContext,
			toDatabaseDto(record.service, record.database, {
				env: this.databases.environment(record),
				externalPort: port?.publishedPort ?? null,
				dataVersion: (await this.data.find(record))?.version ?? null,
				tags: await this.tags.list(record.service.id),
			})
		);
	}
}
