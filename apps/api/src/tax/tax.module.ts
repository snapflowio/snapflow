/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { MikroOrmModule } from '@mikro-orm/nestjs';
import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { LocationModule } from '../location/location.module';
import { OrganizationModule } from '../organization/organization.module';
import { SettlementModule } from '../settlement/settlement.module';
import { AdminTaxController } from './controllers/admin-tax.controller';
import { HostTaxProfileController } from './controllers/host-tax-profile.controller';
import { HostTaxFiling } from './entities/host-tax-filing.entity';
import { HostTaxForm } from './entities/host-tax-form.entity';
import { HostTaxProfile } from './entities/host-tax-profile.entity';
import { HostTaxYear } from './entities/host-tax-year.entity';
import { HostTaxProfileService } from './services/host-tax-profile.service';
import { TaxCorrectionService } from './services/tax-correction.service';
import { TaxExportService } from './services/tax-export.service';
import { TaxFilingService } from './services/tax-filing.service';
import { TaxRecipientCopyService } from './services/tax-recipient-copy.service';
import { TaxThresholdService } from './services/tax-threshold.service';
import { TinEncryptionService } from './services/tin-encryption.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			HostTaxFiling,
			HostTaxForm,
			HostTaxProfile,
			HostTaxYear,
		]),
		AuthModule,
		LocationModule,
		OrganizationModule,
		SettlementModule,
	],
	controllers: [AdminTaxController, HostTaxProfileController],
	providers: [
		HostTaxProfileService,
		TaxCorrectionService,
		TaxExportService,
		TaxFilingService,
		TaxRecipientCopyService,
		TaxThresholdService,
		TinEncryptionService,
	],
	exports: [TaxThresholdService],
})
export class TaxModule {}
