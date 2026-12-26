/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Controller, Get, HttpStatus } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredAnyOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import { SuspendedAccess } from '../../organization/decorators/suspended-access.decorator';
import { OrganizationSuspensionKind } from '../../organization/enums/organization-suspension-kind.enum';
import {
	type PaymentChannelDto,
	paymentChannelSchema,
} from '../dto/channels/payment-channel.dto';
import { PaymentChannelReadService } from '../services/channels/payment-channel-read.service';
import { SettlementPartyAccessService } from '../services/settlement-party-access.service';

@Controller('settlement')
@ApiTags(OpenApiTag.SETTLEMENT)
export class PaymentChannelController {
	constructor(
		private readonly channels: PaymentChannelReadService,
		private readonly partyAccess: SettlementPartyAccessService
	) {}

	@Get('channel')
	@SuspendedAccess(
		OrganizationSuspensionKind.CONTRACT_ENDED,
		OrganizationSuspensionKind.PAYMENT_REVIEW,
		OrganizationSuspensionKind.SANCTIONS
	)
	@ApiOperation({
		summary:
			'Get the payment channel the active organization pays through, with its open charges and latest voucher',
		operationId: 'getPaymentChannel',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: paymentChannelSchema,
	})
	@RequiredAnyOrganizationPermissions({
		billing: ['read'],
		payouts: ['read'],
	})
	async getChannel(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<PaymentChannelDto> {
		return this.channels.get(
			authContext.organizationId,
			await this.partyAccess.readableParties(authContext)
		);
	}
}
