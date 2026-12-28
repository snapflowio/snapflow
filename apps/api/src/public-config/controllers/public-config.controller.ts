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
import { DMCA_RESTORATION } from '../../abuse/constants/abuse-report.constants';
import { enabledSocialProviders } from '../../auth/better-auth/plugins/social-providers';
import { HUMAN_VERIFICATION_ACTION } from '../../auth/constants/auth-paths.constants';
import { PublicEndpoint } from '../../auth/decorators/public-endpoint.decorator';
import { OpenApiTag } from '../../common/constants/openapi.constants';
import { ApiContractResponse } from '../../common/decorators/api-contract-response.decorator';
import { TypedConfigService } from '../../config/services/typed-config.service';
import { toPublicLegalEntityDto } from '../../legal/dto/public-legal-config.dto';
import { LegalDocumentService } from '../../legal/services/legal-document.service';
import { AvailableInMaintenance } from '../../settings/guards/maintenance.guard';
import { SettingsService } from '../../settings/services/settings.service';
import {
	type PublicConfigDto,
	publicConfigSchema,
} from '../dto/public-config.dto';

@Controller('public-config')
@ApiTags(OpenApiTag.PUBLIC_CONFIGURATION)
@PublicEndpoint()
@AvailableInMaintenance()
export class PublicConfigController {
	constructor(
		private readonly config: TypedConfigService,
		private readonly settings: SettingsService,
		private readonly legalDocuments: LegalDocumentService
	) {}

	@Get()
	@ApiOperation({
		summary: 'Get the public configuration of the dashboard',
		operationId: 'getPublicConfig',
	})
	@ApiContractResponse({ status: HttpStatus.OK, schema: publicConfigSchema })
	async get(): Promise<PublicConfigDto> {
		const { signupMode } = await this.settings.get();
		return {
			signupMode,
			analytics: this.config.get('analytics'),
			humanVerification: {
				siteKey: this.config.get('humanVerification.siteKey'),
				action: HUMAN_VERIFICATION_ACTION,
			},
			websiteUrl: this.config.getOrThrow('websiteUrl'),
			legal: {
				documents: this.legalDocuments.publicDocuments(new Date()),
				entity: toPublicLegalEntityDto(this.config.get('legalEntity')),
				dmcaRestoreAfterBusinessDays: DMCA_RESTORATION.minimumBusinessDays,
				dmcaRestoreByBusinessDays: DMCA_RESTORATION.maximumBusinessDays,
			},
			passkeyRpId: this.config.getOrThrow('passkeyRpId'),
			receiptsAvailable: this.config.get('receipts.issuer') !== null,
			windowsMachinesEnabled: this.config.get('machines.windowsEnabled'),
			socialProviders: enabledSocialProviders(this.config),
			settlement: {
				chainId: this.config.get('settlement.chainId'),
				escrowAddress: this.config.get('settlement.escrowAddress'),
				depositRouterAddress: this.config.get(
					'settlement.depositRouterAddress'
				),
				usdcAddress: this.config.get('settlement.usdcAddress'),
				supplierPayoutsAddress: this.config.get(
					'settlement.supplierPayoutsAddress'
				),
				walletConnectProjectId: this.config.get(
					'settlement.walletConnectProjectId'
				),
				unsignedUsageWriteOffDays: this.config.get(
					'settlement.unsignedUsageWriteOffDays'
				),
			},
		};
	}
}
