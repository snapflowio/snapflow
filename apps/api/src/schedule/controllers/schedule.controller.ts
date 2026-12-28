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
	UseGuards,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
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
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { ServiceAccessGuard } from '../../service/guards/service-access.guard';
import {
	type CreateScheduleDto,
	createScheduleSchema,
	type ScheduleDto,
	scheduleSchema,
	toScheduleDto,
	type UpdateScheduleDto,
	updateScheduleSchema,
} from '../dto/schedule.dto';
import { ScheduleAccessGuard } from '../guards/schedule-access.guard';
import { ScheduleService } from '../services/schedule.service';

@Controller()
@ApiTags(OpenApiTag.SCHEDULES)
@ApiErrorResponse()
export class ScheduleController {
	constructor(private readonly schedules: ScheduleService) {}

	@Get('services/:serviceId/schedules')
	@ApiOperation({
		summary: 'List the schedules of a service',
		operationId: 'listServiceSchedules',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: scheduleSchema,
		isArray: true,
	})
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({ schedules: ['read'] })
	async listServiceSchedules(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string
	): Promise<ScheduleDto[]> {
		const schedules = await this.schedules.list(
			authContext.organizationId,
			serviceId
		);
		return schedules.map(toScheduleDto);
	}

	@Post('services/:serviceId/schedules')
	@ApiOperation({
		summary: 'Create a schedule',
		description:
			'Runs a command in a container of the service whenever the cron expression is due in its time zone. A run that is still going when the next one starts is stopped.',
		operationId: 'createServiceSchedule',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: scheduleSchema })
	@UseGuards(ServiceAccessGuard)
	@RequiredOrganizationPermissions({
		schedules: ['write'],
		terminal: ['use'],
	})
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.SCHEDULE,
		targetIdFromResult: (result: ScheduleDto) => result?.id,
	})
	async createServiceSchedule(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('serviceId') serviceId: string,
		@Body({ schema: createScheduleSchema }) input: CreateScheduleDto
	): Promise<ScheduleDto> {
		return toScheduleDto(
			await this.schedules.create(authContext.organizationId, serviceId, input)
		);
	}

	@Get('schedules/:scheduleId')
	@ApiOperation({ summary: 'Get a schedule', operationId: 'getSchedule' })
	@ApiContractResponse({ status: HttpStatus.OK, schema: scheduleSchema })
	@UseGuards(ScheduleAccessGuard)
	@RequiredOrganizationPermissions({ schedules: ['read'] })
	async getSchedule(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('scheduleId') scheduleId: string
	): Promise<ScheduleDto> {
		return toScheduleDto(
			await this.schedules.findOne(authContext.organizationId, scheduleId)
		);
	}

	@Patch('schedules/:scheduleId')
	@ApiOperation({
		summary: 'Update a schedule',
		description:
			'Changes the schedule, turns it on or off, and clears its failure count.',
		operationId: 'updateSchedule',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: scheduleSchema })
	@UseGuards(ScheduleAccessGuard)
	@RequiredOrganizationPermissions({
		schedules: ['write'],
		terminal: ['use'],
	})
	@Audit({
		action: AuditAction.UPDATE,
		targetType: AuditTarget.SCHEDULE,
		targetIdFromRequest: (request) => request.params.scheduleId,
	})
	async updateSchedule(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('scheduleId') scheduleId: string,
		@Body({ schema: updateScheduleSchema }) input: UpdateScheduleDto
	): Promise<ScheduleDto> {
		return toScheduleDto(
			await this.schedules.update(authContext.organizationId, scheduleId, input)
		);
	}

	@Delete('schedules/:scheduleId')
	@ApiOperation({
		summary: 'Delete a schedule',
		description: 'Stops a run in progress and deletes the runs and their logs.',
		operationId: 'deleteSchedule',
	})
	@ApiEmptyResponse({
		status: HttpStatus.NO_CONTENT,
		description: 'Schedule deleted',
	})
	@UseGuards(ScheduleAccessGuard)
	@RequiredOrganizationPermissions({ schedules: ['delete'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.SCHEDULE,
		targetIdFromRequest: (request) => request.params.scheduleId,
	})
	deleteSchedule(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('scheduleId') scheduleId: string
	): Promise<void> {
		return this.schedules.remove(authContext.organizationId, scheduleId);
	}

	@Post('schedules/:scheduleId/run')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary: 'Run a schedule now',
		description:
			'Starts the command once without changing the next scheduled time. Works while the schedule is turned off.',
		operationId: 'runSchedule',
	})
	@ApiContractResponse({ status: HttpStatus.CREATED, schema: deploymentSchema })
	@UseGuards(ScheduleAccessGuard)
	@RequiredOrganizationPermissions({ schedules: ['run'] })
	@Audit({
		action: AuditAction.RUN,
		targetType: AuditTarget.SCHEDULE,
		targetIdFromRequest: (request) => request.params.scheduleId,
	})
	async runSchedule(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('scheduleId') scheduleId: string
	): Promise<DeploymentDto> {
		return toDeploymentDto(
			await this.schedules.run(authContext.organizationId, scheduleId)
		);
	}

	@Get('schedules/:scheduleId/deployments')
	@ApiOperation({
		summary: 'List the runs of a schedule',
		description:
			'Lists the latest runs, newest first. Read the output of a run through its deployment logs.',
		operationId: 'listScheduleDeployments',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: deploymentSchema,
		isArray: true,
	})
	@UseGuards(ScheduleAccessGuard)
	@RequiredOrganizationPermissions({ schedules: ['read'] })
	async listScheduleDeployments(
		@Param('scheduleId') scheduleId: string
	): Promise<DeploymentDto[]> {
		const deployments = await this.schedules.listRuns(scheduleId);
		return deployments.map(toDeploymentDto);
	}
}
