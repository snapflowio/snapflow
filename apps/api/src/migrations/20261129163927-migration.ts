import { Migration } from '@mikro-orm/migrations';

export class Migration20261129163927 extends Migration {

  override name = 'Migration20261129163927';

  override up(): void | Promise<void> {
    this.addSql(`create table "host_payout_registration" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "machineId" uuid not null, "hostAddress" varchar(42) not null, "payoutAddress" varchar(42) not null, "nonce" numeric(40,0) not null, "deadline" timestamptz(3) not null, "signature" text not null, "status" varchar not null, "transactionId" uuid null, "error" text null, "settledAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "host_payout_registration_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_host_payout_registration_transaction" on "host_payout_registration" ("transactionId");`);
    this.addSql(`create index "IDX_host_payout_registration_machine" on "host_payout_registration" ("machineId", "createdAt");`);
    this.addSql(`create unique index "UQ_host_payout_registration_open" on "host_payout_registration" ("chainId", "contractAddress", "hostAddress") where "status" in ('queued', 'sent');`);

    this.addSql(`alter table "escrow_account" add "pendingPayoutAddress" varchar(42) null, add "payoutEffectiveAt" timestamptz(3) null;`);
    this.addSql(`alter table "escrow_account" add constraint "CHK_escrow_account_payout_change" check (("pendingPayoutAddress" is null) = ("payoutEffectiveAt" is null)) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "escrow_signer" drop column "maxFeeBps";`);
    this.addSql(`-- squawk-ignore adding-required-field
alter table "escrow_signer" add "spendCap" numeric(40,0) not null, add "spent" numeric(40,0) not null;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "settings" drop constraint "CHK_settings_markup";`);
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "settings" drop constraint "CHK_settings_non_negative";`);
    this.addSql(`-- squawk-ignore ban-drop-column
alter table "settings" drop column "markupBasisPoints";`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_non_negative" check ("maxCpuPerSandbox" >= 0 and "maxMemoryPerSandbox" >= 0 and "maxDiskPerSandbox" >= 0 and "listingMinimumDownlinkMbps" >= 0 and "listingMinimumUplinkMbps" >= 0 and "listingMinimumDiskRandomReadIops" >= 0 and "listingMinimumDiskSequentialMibps" >= 0 and "verifiedMinimumListedDays" >= 0 and "verifiedMinimumUptimeBasisPoints" >= 0 and "verifiedMinimumSpotChecks" >= 0 and "spotCheckIntervalHoursCommunity" >= 0 and "spotCheckIntervalHoursVerified" >= 0 and "spotCheckMonthlyBudgetCents" >= 0 and "spotCheckToleranceBasisPoints" >= 0 and "settlementConfirmations" >= 0 and "largeDepositConfirmations" >= 0 and "largeDepositThresholdCents" >= 0 and "hostPayoutMinimumCents" >= 0 and "minimumDepositCents" >= 0 and "storageMicroUsdPerGibMonth" >= 0 and "relayFeeMarginBasisPoints" >= 0) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "payment_channel" drop constraint "CHK_payment_channel_amounts";`);
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "payment_channel" drop constraint "CHK_payment_channel_voucher_error";`);
    this.addSql(`-- squawk-ignore ban-drop-column
alter table "payment_channel" drop column "feeBps", drop column "feeReceiverAddress";`);
    this.addSql(`alter table "payment_channel" add constraint "CHK_payment_channel_amounts" check ("chargedMicroUsd" >= 0 and "issuedMicroUsd" >= 0 and "signedMicroUsd" >= 0 and "claimedMicroUsd" >= 0 and "refundedMicroUsd" >= 0 and "signedMicroUsd" <= "issuedMicroUsd") not valid;`);
    this.addSql(`alter table "payment_channel" add constraint "CHK_payment_channel_voucher_error" check ("voucherError" is null or "voucherError" in ('customer_balance', 'signer_cap', 'signer_budget', 'signer_missing', 'signer_thawing', 'signer_revoked', 'signer_expired', 'signer_scope')) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "host_settlement" drop constraint "CHK_host_settlement_status";`);
    this.addSql(`alter table "host_settlement" add constraint "CHK_host_settlement_status" check ("status" in ('queued', 'sent', 'succeeded', 'partial', 'failed')) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "escrow_event" drop constraint "CHK_escrow_event_kind";`);
    this.addSql(`alter table "escrow_event" add constraint "CHK_escrow_event_kind" check ("kind" in ('AccountBlocked', 'AccountUnblocked', 'AutoTopUpDisabled', 'AutoTopUpExecuted', 'AutoTopUpSet', 'ClaimLimitsSet', 'ClaimResult', 'Claimed', 'ClaimsFreezeRearmed', 'ClaimsFrozen', 'DepositCapsSet', 'Deposited', 'EIP712DomainChanged', 'FeeReceiverSet', 'FeesSwept', 'Frozen', 'FrozenReleased', 'HostWithdrawn', 'Paused', 'PayoutAddressSet', 'PayoutChangeCancelled', 'PayoutChangeScheduled', 'RelayFeePaid', 'RoleAdminChanged', 'RoleGranted', 'RoleRevoked', 'RoutedDeposit', 'SignerAuthorized', 'SignerLimitLowerScheduled', 'SignerLimitRaised', 'SignerRevoked', 'SignerThawed', 'SurplusRecovered', 'Unpaused', 'WithdrawalCancelled', 'WithdrawalRequested', 'Withdrawn')) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "settlement_transaction" drop constraint "CHK_settlement_transaction_kind";`);
    this.addSql(`alter table "settlement_transaction" add constraint "CHK_settlement_transaction_kind" check ("kind" in ('host_settlement', 'claim_batch', 'payout_registration', 'sweep_fees', 'wallet_transaction', 'auto_top_up', 'pause_escrow', 'lower_claim_limits')) not valid;`);

    this.addSql(`alter table "host_payout_registration" add constraint "FK_host_payout_registration_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "host_payout_registration" add constraint "FK_host_payout_registration_transaction" foreign key ("transactionId") references "settlement_transaction" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "host_payout_registration" add constraint "CHK_host_payout_registration_status" check ("status" in ('queued', 'sent', 'succeeded', 'failed'));`);
  }

}
