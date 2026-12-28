/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, Get, HttpStatus, Post } from '@nestjs/common';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsMachineAuthContext } from '../../common/decorators/auth-context.decorator';
import { SessionGuarded } from '../../common/decorators/session-guarded.decorator';
import type { MachineAuthContext } from '../../common/types/machine-auth-context.types';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { MachineSessionGuard } from '../../machine/guards/machine-session.guard';
import {
	type MachineSettlementDocumentDto,
	machineSettlementDocumentSchema,
} from '../dto/machine-settlement.dto';
import {
	type HostPayoutRegistrationDto,
	hostPayoutRegistrationSchema,
	type RegisterPayoutAddressDto,
	registerPayoutAddressSchema,
} from '../dto/payouts/host-payout-registration.dto';
import { MachineSettlementService } from '../services/machine-settlement.service';
import { HostPayoutRegistrationService } from '../services/payouts/host-payout-registration.service';

@Controller('machines/settlement')
@ApiTags(OpenApiTag.MACHINE_SETTLEMENT)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineSettlementController {
	constructor(
		private readonly documents: MachineSettlementService,
		private readonly payoutRegistrations: HostPayoutRegistrationService
	) {}

	@Get()
	@ApiOperation({
		summary:
			"The machine's settlement document: payout pin, orders with their funding and earnings",
		operationId: 'getMachineSettlement',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: machineSettlementDocumentSchema,
	})
	document(
		@IsMachineAuthContext() machineContext: MachineAuthContext
	): Promise<MachineSettlementDocumentDto> {
		return this.documents.document(machineContext.machine);
	}

	@Post('payout-address')
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary:
			"Submit the host key's EIP-712 PayoutAddress pinning the organization's payout wallet; Snapflow's relayer sends setPayoutAddressWithSig, which applies at once on the first registration and after the payout change delay otherwise",
		operationId: 'registerMachinePayoutAddress',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: hostPayoutRegistrationSchema,
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			'No host key or payout wallet, a payout other than the payout wallet, one already pinned, a stale nonce or a registration still in flight',
	})
	@ApiResponse({
		status: HttpStatus.UNPROCESSABLE_ENTITY,
		description:
			'The deadline is out of range, the signature does not recover to the host key or the payouts contract would refuse the call',
	})
	@ApiResponse({
		status: HttpStatus.SERVICE_UNAVAILABLE,
		description: 'The settlement chain is unreachable',
	})
	registerPayoutAddress(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Body({ schema: registerPayoutAddressSchema })
		input: RegisterPayoutAddressDto
	): Promise<HostPayoutRegistrationDto> {
		return this.payoutRegistrations.register(machineContext.machine, input);
	}
}
