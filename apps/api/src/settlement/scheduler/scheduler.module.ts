/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { Module } from '@nestjs/common';
import { BillingModule } from '../../billing/billing.module';
import { ControlWakeModule } from '../../infra/control-wake/control-wake.module';
import { RedisConnectionModule } from '../../infra/redis/redis.module';
import { SettingsModule } from '../../settings/settings.module';
import { posterWalletProvider } from '../providers/poster-wallet.provider';
import { relayerWalletProvider } from '../providers/relayer-wallet.provider';
import { SettlementAlertPublisherService } from '../services/alerts/settlement-alert-publisher.service';
import { AutoSweepKeeperService } from '../services/auto-sweep/auto-sweep-keeper.service';
import { AutoTopUpKeeperService } from '../services/auto-top-up/auto-top-up-keeper.service';
import { CollectionService } from '../services/collection/collection.service';
import { CollectionOutcomeService } from '../services/collection/collection-outcome.service';
import { UncollectedWriteOffService } from '../services/collection/uncollected-write-off.service';
import { EarningsAllocationService } from '../services/earnings/earnings-allocation.service';
import { EarningsOutcomeService } from '../services/earnings/earnings-outcome.service';
import { EarningsPostingService } from '../services/earnings/earnings-posting.service';
import { EarningsReductionRelayerService } from '../services/earnings/earnings-reduction-relayer.service';
import { EarningsReductionSettlementService } from '../services/earnings/earnings-reduction-settlement.service';
import { HostAutoWithdrawService } from '../services/earnings/host-auto-withdraw.service';
import { ClaimLimitMetricsService } from '../services/escrow/claim-limit-metrics.service';
import { EscrowCircuitBreakerService } from '../services/escrow/escrow-circuit-breaker.service';
import { EscrowWriterService } from '../services/escrow/escrow-writer.service';
import { SettlementReconciliationService } from '../services/escrow/settlement-reconciliation.service';
import { SettlementIndexerService } from '../services/events/settlement-indexer.service';
import { SettlementReorganizationService } from '../services/events/settlement-reorganization.service';
import { OperatorTransactionService } from '../services/operator/operator-transaction.service';
import { OperatorWalletsService } from '../services/operator/operator-wallets.service';
import { RelayerHealthService } from '../services/operator/relayer-health.service';
import { RelayerRepricingService } from '../services/operator/relayer-repricing.service';
import { RouterOperationService } from '../services/operator/router-operation.service';
import { SettlementOperatorService } from '../services/operator/settlement-operator.service';
import { PayoutRegistrationRelayerService } from '../services/payouts/payout-registration-relayer.service';
import { SupplierAccountRefreshService } from '../services/payouts/supplier-account-refresh.service';
import { PlatformServiceBillerService } from '../services/platform/platform-service-biller.service';
import { CustomerRefundPaymentService } from '../services/refunds/customer-refund-payment.service';
import { SanctionsDepositDenialService } from '../services/sanctions/sanctions-deposit-denial.service';
import { SanctionsListStoreService } from '../services/sanctions/sanctions-list-store.service';
import { SanctionsListSyncService } from '../services/sanctions/sanctions-list-sync.service';
import { SanctionsRescreenService } from '../services/sanctions/sanctions-rescreen.service';
import { VoucherIssueLagMetricsService } from '../services/vouchers/voucher-issue-lag-metrics.service';
import { VoucherIssuerService } from '../services/vouchers/voucher-issuer.service';
import { WalletRelayerService } from '../services/wallets/wallet-relayer.service';
import { SettlementModule } from '../settlement.module';
import { AutoSweepJob } from './jobs/auto-sweep.job';
import { MemberWalletRevocationJob } from './jobs/member-wallet-revocation.job';
import { PlatformServiceBillerJob } from './jobs/platform-service-biller.job';
import { SanctionsEnforcementJob } from './jobs/sanctions-enforcement.job';
import { SanctionsListSyncJob } from './jobs/sanctions-list-sync.job';
import { SanctionsReportingJob } from './jobs/sanctions-reporting.job';
import { SettlementAlertPublisherJob } from './jobs/settlement-alert-publisher.job';
import { SettlementIndexerJob } from './jobs/settlement-indexer.job';
import { SettlementOperatorJob } from './jobs/settlement-operator.job';
import { SettlementReconciliationJob } from './jobs/settlement-reconciliation.job';
import { TeamWalletCustodyCheckJob } from './jobs/team-wallet-custody-check.job';
import { VoucherIssuerJob } from './jobs/voucher-issuer.job';

@Module({
	imports: [
		BillingModule,
		ControlWakeModule,
		RedisConnectionModule,
		SettingsModule,
		SettlementModule,
	],
	providers: [
		posterWalletProvider,
		relayerWalletProvider,
		AutoSweepJob,
		AutoSweepKeeperService,
		AutoTopUpKeeperService,
		CollectionOutcomeService,
		CollectionService,
		UncollectedWriteOffService,
		CustomerRefundPaymentService,
		EarningsAllocationService,
		EarningsOutcomeService,
		EarningsPostingService,
		EarningsReductionRelayerService,
		EarningsReductionSettlementService,
		HostAutoWithdrawService,
		EscrowCircuitBreakerService,
		SettlementAlertPublisherJob,
		SettlementAlertPublisherService,
		SettlementIndexerJob,
		SettlementIndexerService,
		SettlementReorganizationService,
		SettlementReconciliationJob,
		SettlementReconciliationService,
		EscrowWriterService,
		ClaimLimitMetricsService,
		VoucherIssueLagMetricsService,
		MemberWalletRevocationJob,
		OperatorTransactionService,
		OperatorWalletsService,
		PlatformServiceBillerJob,
		PlatformServiceBillerService,
		PayoutRegistrationRelayerService,
		RelayerHealthService,
		RelayerRepricingService,
		RouterOperationService,
		SanctionsDepositDenialService,
		SanctionsEnforcementJob,
		SanctionsListStoreService,
		SanctionsListSyncJob,
		SanctionsListSyncService,
		SanctionsReportingJob,
		SanctionsRescreenService,
		SettlementOperatorJob,
		SettlementOperatorService,
		SupplierAccountRefreshService,
		TeamWalletCustodyCheckJob,
		VoucherIssuerJob,
		VoucherIssuerService,
		WalletRelayerService,
	],
})
export class SettlementSchedulerModule {}
