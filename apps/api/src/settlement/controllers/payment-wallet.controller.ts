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
	Post,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuditAction } from '@snapflow/schemas/audit/enums/audit-action.enum';
import { AuditTarget } from '@snapflow/schemas/audit/enums/audit-target.enum';
import { Audit } from '../../audit/decorators/audit.decorator';
import {
	AllowAuthMethods,
	AuthMethod,
} from '../../auth/decorators/allow-auth-methods.decorator';
import { RequireFreshSession } from '../../auth/decorators/require-fresh-session.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { ApiEmptyResponse } from '../../common/decorators/api-empty-response.decorator';
import { IsOrganizationAuthContext } from '../../common/decorators/auth-context.decorator';
import type { OrganizationAuthContext } from '../../common/types/organization-auth-context.types';
import { RefuseSanctionedRegions } from '../../location/decorators/refuse-sanctioned-regions.decorator';
import { RequiredOrganizationPermissions } from '../../organization/decorators/required-organization-permissions.decorator';
import {
	type LinkPaymentWalletDto,
	linkPaymentWalletSchema,
	type PaymentWalletDto,
	paymentWalletSchema,
	type SiweNonceDto,
	siweNonceSchema,
	toPaymentWalletDto,
} from '../dto/wallets/payment-wallet.dto';
import { PaymentWalletService } from '../services/wallets/payment-wallet.service';
import { SiweLinkService } from '../services/wallets/siwe-link.service';

@Controller('wallets')
@ApiTags(OpenApiTag.WALLETS)
@AllowAuthMethods([AuthMethod.SESSION])
export class PaymentWalletController {
	constructor(
		private readonly wallets: PaymentWalletService,
		private readonly siwe: SiweLinkService
	) {}

	@Get()
	@ApiOperation({
		summary: 'List the payout wallet of the active organization',
		operationId: 'listPaymentWallets',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: paymentWalletSchema,
		isArray: true,
	})
	@RequiredOrganizationPermissions({ payouts: ['read'] })
	async list(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<PaymentWalletDto[]> {
		const wallets = await this.wallets.list(authContext.organizationId);
		return wallets.map(toPaymentWalletDto);
	}

	@Post('siwe-nonce')
	@ApiOperation({
		summary:
			'Issue a nonce and the fields of the Sign-In With Ethereum message that links the payout wallet',
		operationId: 'createWalletSiweNonce',
	})
	@ApiContractResponse({
		status: HttpStatus.OK,
		schema: siweNonceSchema,
	})
	@RequiredOrganizationPermissions({ payouts: ['manage'] })
	createSiweNonce(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<SiweNonceDto> {
		return this.siwe.issueNonce(authContext.organizationId);
	}

	@Post()
	@RefuseSanctionedRegions()
	@ApiOperation({
		summary:
			'Link the wallet that signed a Sign-In With Ethereum message as the payout wallet, replacing the current one',
		operationId: 'linkPaymentWallet',
	})
	@ApiContractResponse({
		status: HttpStatus.CREATED,
		schema: paymentWalletSchema,
	})
	@RequireFreshSession()
	@RequiredOrganizationPermissions({ payouts: ['manage'] })
	@Audit({
		action: AuditAction.CREATE,
		targetType: AuditTarget.PAYMENT_WALLET,
		targetIdFromResult: (result: PaymentWalletDto) => result.id,
		resultMetadata: {
			address: (result: PaymentWalletDto) => result.address,
			sanctionsStatus: (result: PaymentWalletDto) => result.sanctionsStatus,
		},
	})
	async link(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext,
		@Body({ schema: linkPaymentWalletSchema }) input: LinkPaymentWalletDto
	): Promise<PaymentWalletDto> {
		return toPaymentWalletDto(
			await this.wallets.link(
				authContext.organizationId,
				authContext.userId,
				input
			)
		);
	}

	@Delete()
	@ApiOperation({
		summary: 'Unlink the payout wallet',
		operationId: 'unlinkPaymentWallet',
	})
	@ApiEmptyResponse({ status: HttpStatus.NO_CONTENT })
	@RequireFreshSession()
	@RequiredOrganizationPermissions({ payouts: ['manage'] })
	@Audit({
		action: AuditAction.DELETE,
		targetType: AuditTarget.PAYMENT_WALLET,
	})
	async unlink(
		@IsOrganizationAuthContext() authContext: OrganizationAuthContext
	): Promise<void> {
		await this.wallets.unlink(authContext.organizationId);
	}
}
