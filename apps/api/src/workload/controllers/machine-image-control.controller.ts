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
	ParseUUIDPipe,
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { ActiveMachineSession } from '../../machine/decorators/machine-session.decorator';
import {
	type ImageRegistryCredentials,
	imageRegistryCredentialsSchema,
	type MachineImageInventory,
	machineImageInventorySchema,
} from '../../machine/dto/contract/image-inventory.dto';
import type { MachineSession } from '../../machine/entities/machine-session.entity';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import { MachineSnapshotCredentialsService } from '../../machine/services/desired-state/machine-snapshot-credentials.service';
import { MachineSnapshotInventoryService } from '../../snapshot/services/distribution/machine-snapshot-inventory.service';

@Controller('machines/images')
@ApiTags(OpenApiTag.MACHINE_IMAGE_CONTROL)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineImageControlController {
	constructor(
		private readonly inventory: MachineSnapshotInventoryService,
		private readonly credentials: MachineSnapshotCredentialsService
	) {}

	@Post('observed-inventory')
	@ApiOperation({
		summary: 'Report the complete image inventory of the machine',
		operationId: 'reportMachineImageInventory',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	reportInventory(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Body({ schema: machineImageInventorySchema })
		inventory: MachineImageInventory
	): Promise<void> {
		return this.inventory.report(machineContext.machineId, session, inventory);
	}

	@Get('registries/:registryId/credentials')
	@ApiOperation({
		summary:
			'Read the credentials of a registry a desired image of the machine is pulled from',
		operationId: 'getMachineImageRegistryCredentials',
	})
	@ApiParam({ name: 'registryId', description: 'ID of the registry' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: imageRegistryCredentialsSchema,
	})
	@ApiResponse({
		status: HttpStatus.NOT_FOUND,
		description: 'No desired image of the machine is pulled from the registry',
	})
	getRegistryCredentials(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@ActiveMachineSession() session: MachineSession,
		@Param('registryId', ParseUUIDPipe) registryId: string
	): Promise<ImageRegistryCredentials> {
		return this.credentials.deliver(
			machineContext.machineId,
			session,
			registryId
		);
	}
}
