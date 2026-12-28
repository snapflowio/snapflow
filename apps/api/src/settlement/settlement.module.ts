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
import { BillingModule } from '../billing/billing.module';
import { IdempotencyModule } from '../idempotency/idempotency.module';
import { ControlWakeModule } from '../infra/control-wake/control-wake.module';
import { EncryptionModule } from '../infra/encryption/encryption.module';
import { RedisConnectionModule } from '../infra/redis/redis.module';
import { LegalModule } from '../legal/legal.module';
import { LocationModule } from '../location/location.module';
import { OrganizationModule } from '../organization/organization.module';
import { SettingsModule } from '../settings/settings.module';
import { AdminAccountSuspensionController } from './controllers/admin-account-suspension.controller';
import { AdminCustomerRefundController } from './controllers/admin-customer-refund.controller';
import { AdminEarningsReductionController } from './controllers/admin-earnings-reduction.controller';
import { AdminOfacReportController } from './controllers/admin-ofac-report.controller';
import { AdminSanctionsCaseController } from './controllers/admin-sanctions-case.controller';
import { AdminSettlementAlertController } from './controllers/admin-settlement-alert.controller';
import { AdminSettlementOperationsController } from './controllers/admin-settlement-operations.controller';
import { AutoTopUpLinkController } from './controllers/auto-top-up-link.controller';
import { ChainRpcController } from './controllers/chain-rpc.controller';
import { EscrowController } from './controllers/escrow.controller';
import { HostEarningsController } from './controllers/host-earnings.controller';
import { PaymentChannelController } from './controllers/payment-channel.controller';
import { PaymentWalletController } from './controllers/payment-wallet.controller';
import { SanctionsAppealController } from './controllers/sanctions-appeal.controller';
import { TeamWalletController } from './controllers/team-wallet.controller';
import { VoucherDelegationController } from './controllers/voucher-delegation.controller';
import { SettlementAlert } from './entities/alerts/settlement-alert.entity';
import { AutoSweep } from './entities/auto-sweep/auto-sweep.entity';
import { AutoTopUp } from './entities/auto-top-up/auto-top-up.entity';
import { PaymentChannel } from './entities/channels/payment-channel.entity';
import { PaymentChannelCharge } from './entities/channels/payment-channel-charge.entity';
import { CollectionRun } from './entities/collection/collection-run.entity';
import { DelegatedSigner } from './entities/delegated-signer/delegated-signer.entity';
import { EscrowSigner } from './entities/delegated-signer/escrow-signer.entity';
import { SignatureAudit } from './entities/delegated-signer/signature-audit.entity';
import { EarningsAllocation } from './entities/earnings/earnings-allocation.entity';
import { EarningsPosting } from './entities/earnings/earnings-posting.entity';
import { EarningsPostingItem } from './entities/earnings/earnings-posting-item.entity';
import { EarningsReduction } from './entities/earnings/earnings-reduction.entity';
import { HostOffset } from './entities/earnings/host-offset.entity';
import { EscrowAccount } from './entities/escrow/escrow-account.entity';
import { EscrowAutoSweep } from './entities/escrow/escrow-auto-sweep.entity';
import { EscrowAutoTopUp } from './entities/escrow/escrow-auto-top-up.entity';
import { EscrowContractState } from './entities/escrow/escrow-contract-state.entity';
import { SettlementChainCursor } from './entities/escrow/settlement-chain-cursor.entity';
import { SettlementEvent } from './entities/events/settlement-event.entity';
import { PaymentHistoryChannel } from './entities/history/payment-history-channel.entity';
import { PaymentHistoryClaimAttempt } from './entities/history/payment-history-claim-attempt.entity';
import { PaymentHistoryFeeSweep } from './entities/history/payment-history-fee-sweep.entity';
import { PaymentHistoryHostSettlement } from './entities/history/payment-history-host-settlement.entity';
import { PaymentHistoryVoucher } from './entities/history/payment-history-voucher.entity';
import { HostPayoutRegistration } from './entities/payouts/host-payout-registration.entity';
import { HostWithdrawal } from './entities/payouts/host-withdrawal.entity';
import { SupplierAccount } from './entities/payouts/supplier-account.entity';
import { CustomerRefund } from './entities/refunds/customer-refund.entity';
import { CustomerRefundLine } from './entities/refunds/customer-refund-line.entity';
import { BlockedPropertyBatch } from './entities/sanctions/blocked-property-batch.entity';
import { OfacReport } from './entities/sanctions/ofac-report.entity';
import { SanctionedAddress } from './entities/sanctions/sanctioned-address.entity';
import { SanctionedParty } from './entities/sanctions/sanctioned-party.entity';
import { SanctionsAppeal } from './entities/sanctions/sanctions-appeal.entity';
import { SanctionsCase } from './entities/sanctions/sanctions-case.entity';
import { SanctionsListSource } from './entities/sanctions/sanctions-list-source.entity';
import { SanctionsRejection } from './entities/sanctions/sanctions-rejection.entity';
import { SanctionsSubject } from './entities/sanctions/sanctions-subject.entity';
import { SettlementTransaction } from './entities/settlement-transaction.entity';
import { PaymentVoucher } from './entities/vouchers/payment-voucher.entity';
import { PaymentWallet } from './entities/wallets/payment-wallet.entity';
import { TeamWallet } from './entities/wallets/team-wallet.entity';
import { TeamWalletOwner } from './entities/wallets/team-wallet-owner.entity';
import { WalletTransaction } from './entities/wallets/wallet-transaction.entity';
import { AutoSweepService } from './services/auto-sweep/auto-sweep.service';
import { AutoTopUpService } from './services/auto-top-up/auto-top-up.service';
import { AutoTopUpConsentService } from './services/auto-top-up/auto-top-up-consent.service';
import { ChainRpcProxyService } from './services/chain/chain-rpc-proxy.service';
import { PaymentChannelService } from './services/channels/payment-channel.service';
import { PaymentChannelReadService } from './services/channels/payment-channel-read.service';
import { ChargeCoverageService } from './services/collection/charge-coverage.service';
import { DelegatedSignerService } from './services/delegated-signer/delegated-signer.service';
import { DelegatedSignerKeyService } from './services/delegated-signer/delegated-signer-key.service';
import { EarningsReductionService } from './services/earnings/earnings-reduction.service';
import { EarningsReductionDirectoryService } from './services/earnings/earnings-reduction-directory.service';
import { MinedReductionService } from './services/earnings/mined-reduction.service';
import { SpendableMarginService } from './services/earnings/spendable-margin.service';
import { EscrowAccountService } from './services/escrow/escrow-account.service';
import { EscrowPendingService } from './services/escrow/escrow-pending.service';
import { EscrowPendingChainService } from './services/escrow/escrow-pending-chain.service';
import { ProjectionJournalService } from './services/events/projection-journal.service';
import { SettlementAttributionService } from './services/events/settlement-attribution.service';
import { SettlementIngestionService } from './services/events/settlement-ingestion.service';
import { SettlementPayoutsProjectionService } from './services/events/settlement-payouts-projection.service';
import { SettlementProjectionService } from './services/events/settlement-projection.service';
import { AccountSuspensionService } from './services/funds/account-suspension.service';
import { SettlementLedgerService } from './services/ledger/settlement-ledger.service';
import { SettlementOperationsService } from './services/operator/settlement-operations.service';
import { HostEarningsService } from './services/payouts/host-earnings.service';
import { HostEarningsHistoryService } from './services/payouts/host-earnings-history.service';
import { HostPayoutRegistrationService } from './services/payouts/host-payout-registration.service';
import { HostTaxStatusService } from './services/payouts/host-tax-status.service';
import { HostWithdrawalService } from './services/payouts/host-withdrawal.service';
import { HostWithdrawalQueueService } from './services/payouts/host-withdrawal-queue.service';
import { MachinePayoutStateService } from './services/payouts/machine-payout-state.service';
import { PayoutReadinessService } from './services/payouts/payout-readiness.service';
import { SupplierAccountService } from './services/payouts/supplier-account.service';
import { CustomerRefundService } from './services/refunds/customer-refund.service';
import { MeteringRefundService } from './services/refunds/metering-refund.service';
import { RefundHostRecoveryService } from './services/refunds/refund-host-recovery.service';
import { RefundPaidService } from './services/refunds/refund-paid.service';
import { RefundReinstatementService } from './services/refunds/refund-reinstatement.service';
import { TreasuryTransferReaderService } from './services/refunds/treasury-transfer-reader.service';
import { RelayFeeQuoteService } from './services/relay/relay-fee-quote.service';
import { BlockedPropertyService } from './services/sanctions/blocked-property.service';
import { SanctionsAdminService } from './services/sanctions/sanctions-admin.service';
import { SanctionsAppealService } from './services/sanctions/sanctions-appeal.service';
import { SanctionsCaseService } from './services/sanctions/sanctions-case.service';
import { SanctionsEnforcementService } from './services/sanctions/sanctions-enforcement.service';
import { SanctionsObservationService } from './services/sanctions/sanctions-observation.service';
import { SanctionsPayoutGuardService } from './services/sanctions/sanctions-payout-guard.service';
import { SanctionsRejectionService } from './services/sanctions/sanctions-rejection.service';
import { SanctionsReportingService } from './services/sanctions/sanctions-reporting.service';
import { SanctionsSubjectService } from './services/sanctions/sanctions-subject.service';
import { SettlementPartyAccessService } from './services/settlement-party-access.service';
import { SettlementWakeService } from './services/settlement-wake.service';
import { VoucherDelegationService } from './services/vouchers/voucher-delegation.service';
import { VoucherIssuanceService } from './services/vouchers/voucher-issuance.service';
import { MemberWalletRevocationService } from './services/wallets/member-wallet-revocation.service';
import { PaymentWalletService } from './services/wallets/payment-wallet.service';
import { SanctionsScreeningService } from './services/wallets/sanctions-screening.service';
import { SiweLinkService } from './services/wallets/siwe-link.service';
import { TeamWalletService } from './services/wallets/team-wallet.service';
import { TeamWalletCustodyCheckService } from './services/wallets/team-wallet-custody-check.service';
import { WalletFeeService } from './services/wallets/wallet-fee.service';
import { WalletRecoveryService } from './services/wallets/wallet-recovery.service';
import { WalletTransactionService } from './services/wallets/wallet-transaction.service';
import { WalletTransactionOutcomeService } from './services/wallets/wallet-transaction-outcome.service';
import { SettlementChainModule } from './settlement-chain.module';
import { SettlementSignerModule } from './settlement-signer.module';

@Module({
	imports: [
		MikroOrmModule.forFeature([
			AutoSweep,
			SettlementAlert,
			AutoTopUp,
			CollectionRun,
			CustomerRefund,
			CustomerRefundLine,
			DelegatedSigner,
			EarningsAllocation,
			EarningsPosting,
			EarningsPostingItem,
			EarningsReduction,
			EscrowAccount,
			EscrowAutoSweep,
			EscrowAutoTopUp,
			EscrowContractState,
			EscrowSigner,
			HostOffset,
			HostPayoutRegistration,
			HostWithdrawal,
			OfacReport,
			PaymentChannel,
			PaymentChannelCharge,
			PaymentHistoryChannel,
			PaymentHistoryClaimAttempt,
			PaymentHistoryFeeSweep,
			PaymentHistoryHostSettlement,
			PaymentHistoryVoucher,
			PaymentVoucher,
			PaymentWallet,
			SanctionedAddress,
			SanctionedParty,
			BlockedPropertyBatch,
			SanctionsAppeal,
			SanctionsCase,
			SanctionsListSource,
			SanctionsRejection,
			SanctionsSubject,
			SettlementChainCursor,
			SettlementEvent,
			SettlementTransaction,
			SignatureAudit,
			SupplierAccount,
			TeamWallet,
			TeamWalletOwner,
			WalletTransaction,
		]),
		AuthModule,
		OrganizationModule,
		BillingModule,
		EncryptionModule,
		IdempotencyModule,
		LegalModule,
		ControlWakeModule,
		LocationModule,
		RedisConnectionModule,
		SettingsModule,
		SettlementChainModule,
		SettlementSignerModule,
	],
	controllers: [
		AdminAccountSuspensionController,
		AdminSettlementOperationsController,
		AdminOfacReportController,
		AdminSanctionsCaseController,
		AdminSettlementAlertController,
		HostEarningsController,
		AdminCustomerRefundController,
		AdminEarningsReductionController,
		AutoTopUpLinkController,
		ChainRpcController,
		EscrowController,
		PaymentChannelController,
		PaymentWalletController,
		SanctionsAppealController,
		TeamWalletController,
		VoucherDelegationController,
	],
	providers: [
		AutoSweepService,
		AutoTopUpConsentService,
		AutoTopUpService,
		ChainRpcProxyService,
		DelegatedSignerKeyService,
		DelegatedSignerService,
		EscrowAccountService,
		EscrowPendingChainService,
		EscrowPendingService,
		SettlementAttributionService,
		SettlementIngestionService,
		SettlementLedgerService,
		ProjectionJournalService,
		SettlementPayoutsProjectionService,
		SettlementProjectionService,
		HostEarningsService,
		HostEarningsHistoryService,
		HostTaxStatusService,
		HostWithdrawalQueueService,
		HostWithdrawalService,
		SupplierAccountService,
		AccountSuspensionService,
		SettlementOperationsService,
		TeamWalletCustodyCheckService,
		HostPayoutRegistrationService,
		ChargeCoverageService,
		CustomerRefundService,
		RefundReinstatementService,
		RefundPaidService,
		MeteringRefundService,
		RefundHostRecoveryService,
		TreasuryTransferReaderService,
		MinedReductionService,
		EarningsReductionService,
		EarningsReductionDirectoryService,
		SpendableMarginService,
		MachinePayoutStateService,
		MemberWalletRevocationService,
		PaymentChannelReadService,
		PaymentChannelService,
		PaymentWalletService,
		PayoutReadinessService,
		RelayFeeQuoteService,
		SanctionsAdminService,
		BlockedPropertyService,
		SanctionsAppealService,
		SanctionsCaseService,
		SanctionsEnforcementService,
		SanctionsObservationService,
		SanctionsPayoutGuardService,
		SanctionsRejectionService,
		SanctionsReportingService,
		SanctionsScreeningService,
		SanctionsSubjectService,
		SettlementPartyAccessService,
		SettlementWakeService,
		SiweLinkService,
		TeamWalletService,
		VoucherDelegationService,
		VoucherIssuanceService,
		WalletFeeService,
		WalletRecoveryService,
		WalletTransactionOutcomeService,
		WalletTransactionService,
	],
	exports: [
		ChargeCoverageService,
		HostWithdrawalQueueService,
		SupplierAccountService,
		TeamWalletCustodyCheckService,
		TreasuryTransferReaderService,
		SettlementChainModule,
		SettlementSignerModule,
		SettlementAttributionService,
		SettlementIngestionService,
		SettlementLedgerService,
		HostPayoutRegistrationService,
		HostTaxStatusService,
		MachinePayoutStateService,
		MemberWalletRevocationService,
		PaymentChannelService,
		PaymentWalletService,
		RefundPaidService,
		RefundReinstatementService,
		SanctionsCaseService,
		SanctionsEnforcementService,
		SanctionsObservationService,
		SanctionsPayoutGuardService,
		SanctionsRejectionService,
		SanctionsReportingService,
		SanctionsScreeningService,
		SanctionsSubjectService,
		SettlementWakeService,
		SpendableMarginService,
		PayoutReadinessService,
		RelayFeeQuoteService,
		VoucherIssuanceService,
		WalletFeeService,
		WalletTransactionOutcomeService,
		WalletTransactionService,
	],
})
export class SettlementModule {}
