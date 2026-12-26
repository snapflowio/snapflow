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
import { LocationModule } from '../location/location.module';
import { SettingsModule } from '../settings/settings.module';
import { SettlementChainModule } from '../settlement/settlement-chain.module';
import { SettlementSignerModule } from '../settlement/settlement-signer.module';
import { ApiKeyBudgetController } from './controllers/api-key-budget.controller';
import { BillingController } from './controllers/billing.controller';
import { BillingBudgetController } from './controllers/billing-budget.controller';
import { BillingProfileController } from './controllers/billing-profile.controller';
import { BillingReceiptController } from './controllers/billing-receipt.controller';
import { BillingStatementController } from './controllers/billing-statement.controller';
import { ApiKeyBudget } from './entities/api-key-budget.entity';
import { BillingBudget } from './entities/billing-budget.entity';
import { BillingBudgetVersion } from './entities/billing-budget-version.entity';
import { BillingEvidenceBundle } from './entities/billing-evidence-bundle.entity';
import { BillingLedgerAccount } from './entities/billing-ledger-account.entity';
import { BillingLedgerEntry } from './entities/billing-ledger-entry.entity';
import { BillingLedgerTransaction } from './entities/billing-ledger-transaction.entity';
import { BillingLineAdjustment } from './entities/billing-line-adjustment.entity';
import { BillingLineItem } from './entities/billing-line-item.entity';
import { BillingLineQuarantine } from './entities/billing-line-quarantine.entity';
import { BillingProfile } from './entities/billing-profile.entity';
import { BillingReceipt } from './entities/billing-receipt.entity';
import { BillingTaxEvidence } from './entities/billing-tax-evidence.entity';
import { ConsumptionTaxFiling } from './entities/consumption-tax-filing.entity';
import { ConsumptionTaxRemittance } from './entities/consumption-tax-remittance.entity';
import { EarlySessionFailure } from './entities/early-session-failure.entity';
import { OrganizationFunding } from './entities/organization-funding.entity';
import { PlacementBillingAuthorization } from './entities/placement-billing-authorization.entity';
import { StorageCharge } from './entities/storage-charge.entity';
import { ApiKeyBudgetService } from './services/api-key-budget.service';
import { BillingBudgetService } from './services/billing-budget.service';
import { BillingConfigService } from './services/billing-config.service';
import { BillingOverviewService } from './services/billing-overview.service';
import { BillingProfileService } from './services/billing-profile.service';
import { BillingReceiptService } from './services/billing-receipt.service';
import { BillingStatementService } from './services/billing-statement.service';
import { BillingTaxIdCipher } from './services/billing-tax-id-cipher.service';
import { ConsumptionTaxRemittanceService } from './services/consumption-tax-remittance.service';
import { ConsumptionTaxReportService } from './services/consumption-tax-report.service';
import { BillingAttestationService } from './services/evidence/billing-attestation.service';
import { BillingEvidenceAuditorService } from './services/evidence/billing-evidence-auditor.service';
import { BillingEvidenceBundleService } from './services/evidence/billing-evidence-bundle.service';
import { BillingEvidenceRetentionService } from './services/evidence/billing-evidence-retention.service';
import { BillingQuarantineService } from './services/evidence/billing-quarantine.service';
import { FundingStateService } from './services/funding-state.service';
import { BillingLedgerService } from './services/ledger/billing-ledger.service';
import { LedgerRetentionService } from './services/ledger/ledger-retention.service';
import { BillingLineAdjustmentService } from './services/line-item/billing-line-adjustment.service';
import { BillingLineItemService } from './services/line-item/billing-line-item.service';
import { BillingLineQueryService } from './services/line-item/billing-line-query.service';
import { PlacementBillingAuthorizationService } from './services/placement/placement-billing-authorization.service';
import { PlacementBillingCapacityService } from './services/placement/placement-billing-capacity.service';
import { StorageBillingService } from './services/storage-billing.service';
import { VatIdValidationService } from './services/vat-id-validation.service';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			ApiKeyBudget,
			BillingBudget,
			BillingBudgetVersion,
			BillingEvidenceBundle,
			BillingLedgerAccount,
			BillingLedgerEntry,
			BillingLedgerTransaction,
			BillingLineAdjustment,
			BillingLineItem,
			BillingLineQuarantine,
			EarlySessionFailure,
			BillingProfile,
			BillingReceipt,
			BillingTaxEvidence,
			ConsumptionTaxFiling,
			ConsumptionTaxRemittance,
			OrganizationFunding,
			PlacementBillingAuthorization,
			StorageCharge,
		]),
		AuthModule,
		EncryptionModule,
		LocationModule,
		SettingsModule,
		SettlementChainModule,
		SettlementSignerModule,
	],
	controllers: [
		ApiKeyBudgetController,
		BillingController,
		BillingBudgetController,
		BillingProfileController,
		BillingReceiptController,
		BillingStatementController,
	],
	providers: [
		ApiKeyBudgetService,
		BillingAttestationService,
		BillingBudgetService,
		BillingEvidenceAuditorService,
		BillingEvidenceBundleService,
		BillingEvidenceRetentionService,
		BillingLineAdjustmentService,
		BillingLineItemService,
		BillingLineQueryService,
		BillingConfigService,
		BillingOverviewService,
		BillingQuarantineService,
		FundingStateService,
		BillingProfileService,
		BillingReceiptService,
		BillingStatementService,
		PlacementBillingAuthorizationService,
		PlacementBillingCapacityService,
		StorageBillingService,
		BillingLedgerService,
		LedgerRetentionService,
		BillingTaxIdCipher,
		ConsumptionTaxRemittanceService,
		ConsumptionTaxReportService,
		VatIdValidationService,
	],
	exports: [
		BillingProfileService,
		ConsumptionTaxRemittanceService,
		ConsumptionTaxReportService,
		ApiKeyBudgetService,
		BillingAttestationService,
		BillingEvidenceBundleService,
		BillingLineAdjustmentService,
		BillingLineItemService,
		BillingOverviewService,
		FundingStateService,
		PlacementBillingAuthorizationService,
		PlacementBillingCapacityService,
		StorageBillingService,
		BillingQuarantineService,
		BillingLedgerService,
		LedgerRetentionService,
		BillingEvidenceRetentionService,
	],
})
export class BillingModule {}
