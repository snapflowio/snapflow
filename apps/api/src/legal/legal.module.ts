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
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { OrganizationModule } from '../organization/organization.module';
import { ContractTerminationController } from './controllers/contract-termination.controller';
import { LegalAcceptanceController } from './controllers/legal-acceptance.controller';
import { DeletedAccount } from './entities/deleted-account.entity';
import { LegalAcceptance } from './entities/legal-acceptance.entity';
import { ConsumerContractService } from './services/consumer-contract.service';
import { ContractTerminationService } from './services/contract-termination.service';
import { LegalAcceptanceService } from './services/legal-acceptance.service';
import { LegalChangeNoticeService } from './services/legal-change-notice.service';
import { LegalDocumentService } from './services/legal-document.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([DeletedAccount, LegalAcceptance]),
		AuthModule,
		EncryptionModule,
		OrganizationModule,
	],
	controllers: [ContractTerminationController, LegalAcceptanceController],
	providers: [
		ConsumerContractService,
		ContractTerminationService,
		LegalAcceptanceService,
		LegalChangeNoticeService,
		LegalDocumentService,
	],
	exports: [
		ContractTerminationService,
		LegalAcceptanceService,
		LegalChangeNoticeService,
		LegalDocumentService,
	],
})
export class LegalModule {}
