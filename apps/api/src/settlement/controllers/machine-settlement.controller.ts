/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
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
	type HostPayoutRegistrationDto,
	hostPayoutRegistrationSchema,
	type RegisterPayoutAddressDto,
	registerPayoutAddressSchema,
} from '../dto/host-payout-registration.dto';
import {
	type HostSettlementDto,
	hostSettlementSchema,
	type SettleMachineChannelsDto,
	settleMachineChannelsSchema,
} from '../dto/host-settlement.dto';
import { HostPayoutRegistrationService } from '../services/payouts/host-payout-registration.service';
import { HostSettlementService } from '../services/settlements/host-settlement.service';

@Controller('machines/settlement/v1')
@ApiTags(OpenApiTag.MACHINE_SETTLEMENT)
@PublicEndpoint()
@SessionGuarded(MachineSessionGuard)
export class MachineSettlementController {
	constructor(
		private readonly settlements: HostSettlementService,
		private readonly payoutRegistrations: HostPayoutRegistrationService
	) {}

	@Post('payout-address')
	@RefuseSanctionedRegions()
	@HttpCode(HttpStatus.ACCEPTED)
	@ApiOperation({
		summary:
			"Submit the host key's EIP-712 PayoutAddress pinning the organization's payout wallet; Snapflow's relayer sends setPayoutAddressWithSig, which applies at once on the first registration and after the escrow's payout change delay otherwise",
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
			'The deadline is out of range, the signature does not recover to the host key or the escrow would refuse the call',
	})
	@ApiResponse({
		status: HttpStatus.SERVICE_UNAVAILABLE,
		description: 'The escrow is paused or the settlement chain is unreachable',
	})
	registerPayoutAddress(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Body({ schema: registerPayoutAddressSchema })
		input: RegisterPayoutAddressDto
	): Promise<HostPayoutRegistrationDto> {
		return this.payoutRegistrations.register(machineContext.machine, input);
	}

	@Post('settlements')
	@RefuseSanctionedRegions()
	@HttpCode(HttpStatus.ACCEPTED)
	@ApiOperation({
		summary:
			"Submit the host key's EIP-712 HostWithdrawal with the channels to claim; Snapflow's relayer sends claimBatchAndWithdraw and is repaid the relay fee from the earnings past the withdrawal delay, or only claimBatch at its own gas when the relay fee is 0",
		operationId: 'settleMachineChannels',
	})
	@ApiContractResponse({
		status: HttpStatus.ACCEPTED,
		schema: hostSettlementSchema,
	})
	@ApiResponse({
		status: HttpStatus.CONFLICT,
		description:
			"No host key or payout wallet, a pinned payout other than the payout wallet or none yet, a channel with nothing to claim, the escrow's hourly claim limit used up, claims the escrow would pay nothing for, a stale nonce or a settlement still in flight",
	})
	@ApiResponse({
		status: HttpStatus.TOO_MANY_REQUESTS,
		description:
			'The host key already handed the relayer a settlement without a relay fee in this claim hour',
	})
	@ApiResponse({
		status: HttpStatus.UNPROCESSABLE_ENTITY,
		description:
			'The deadline is out of range, the signature does not recover to the host key, the escrow would refuse the call or the relay fee does not cover the gas',
	})
	@ApiResponse({
		status: HttpStatus.SERVICE_UNAVAILABLE,
		description: 'The settlement chain is unreachable',
	})
	settle(
		@IsMachineAuthContext() machineContext: MachineAuthContext,
		@Body({ schema: settleMachineChannelsSchema })
		input: SettleMachineChannelsDto
	): Promise<HostSettlementDto> {
		return this.settlements.settle(machineContext.machine, input);
	}
}
