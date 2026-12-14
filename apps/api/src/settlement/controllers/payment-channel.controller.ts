/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	Controller,
	Get,
	HttpStatus,
	Param,
	ParseUUIDPipe,
	Query,
} from '@nestjs/common';
import { ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RequiredAnyOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type ListPaymentChannelsQueryDto,
	listPaymentChannelsQuerySchema,
	type PaymentChannelDto,
	type PaymentChannelPageDto,
	paymentChannelPageSchema,
	paymentChannelSchema,
} from '../dto/payment-channel.dto';
import { PaymentChannelReadService } from '../services/channels/payment-channel-read.service';
import { SettlementPartyAccessService } from '../services/settlement-party-access.service';

@Controller('settlement')
@ApiTags(OpenApiTag.SETTLEMENT)
export class PaymentChannelController {
	constructor(
		private readonly channels: PaymentChannelReadService,
		private readonly partyAccess: SettlementPartyAccessService
	) {}

	@Get('channels')
	@ApiOperation({
		summary:
			'List the payment channels the active organization pays or is paid through, newest first, with their latest voucher',
		operationId: 'listPaymentChannels',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: paymentChannelPageSchema,
	})
	@RequiredAnyOrganizationPermissions({
		billing: ['read'],
		payouts: ['read'],
	})
	async listChannels(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Query({ schema: listPaymentChannelsQuerySchema })
		query: ListPaymentChannelsQueryDto
	): Promise<PaymentChannelPageDto> {
		return this.channels.list(
			authContext.organizationId,
			await this.partyAccess.readableParties(authContext, query.role),
			query
		);
	}

	@Get('channels/:paymentChannelId')
	@ApiOperation({
		summary: 'Get a payment channel with its latest voucher',
		operationId: 'getPaymentChannel',
	})
	@ApiParam({ name: 'paymentChannelId', format: 'uuid' })
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: paymentChannelSchema,
	})
	@RequiredAnyOrganizationPermissions({
		billing: ['read'],
		payouts: ['read'],
	})
	async getChannel(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Param('paymentChannelId', ParseUUIDPipe) paymentChannelId: string
	): Promise<PaymentChannelDto> {
		return this.channels.get(
			authContext.organizationId,
			await this.partyAccess.readableParties(authContext),
			paymentChannelId
		);
	}
}
