import { Migration } from '@mikro-orm/migrations';

export class Migration20261130182605 extends Migration {

  override name = 'Migration20261130182605';

  override up(): void | Promise<void> {
    this.addSql(`alter table "settings" add "listingMinimumDownlinkMbps" integer not null default 200, add "listingMinimumUplinkMbps" integer not null default 100, add "listingMinimumDiskRandomReadIops" integer not null default 20000, add "listingMinimumDiskSequentialMibps" integer not null default 500, add "verifiedMinimumListedDays" integer not null default 30, add "verifiedMinimumUptimeBasisPoints" integer not null default 9900, add "verifiedMinimumSpotChecks" integer not null default 2, add "spotCheckIntervalHoursCommunity" integer not null default 24, add "spotCheckIntervalHoursVerified" integer not null default 168, add "spotCheckToleranceBasisPoints" integer not null default 2000;`);
    this.addSql(`-- squawk-ignore ban-drop-default
alter table "settings" alter column "listingMinimumDownlinkMbps" drop default, alter column "listingMinimumUplinkMbps" drop default, alter column "listingMinimumDiskRandomReadIops" drop default, alter column "listingMinimumDiskSequentialMibps" drop default, alter column "verifiedMinimumListedDays" drop default, alter column "verifiedMinimumUptimeBasisPoints" drop default, alter column "verifiedMinimumSpotChecks" drop default, alter column "spotCheckIntervalHoursCommunity" drop default, alter column "spotCheckIntervalHoursVerified" drop default, alter column "spotCheckToleranceBasisPoints" drop default;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "settings" drop constraint "CHK_settings_non_negative";`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_non_negative" check ("maxCpuPerSandbox" >= 0 and "maxMemoryPerSandbox" >= 0 and "maxDiskPerSandbox" >= 0 and "listingMinimumDownlinkMbps" >= 0 and "listingMinimumUplinkMbps" >= 0 and "listingMinimumDiskRandomReadIops" >= 0 and "listingMinimumDiskSequentialMibps" >= 0 and "verifiedMinimumListedDays" >= 0 and "verifiedMinimumUptimeBasisPoints" >= 0 and "verifiedMinimumSpotChecks" >= 0 and "spotCheckIntervalHoursCommunity" >= 0 and "spotCheckIntervalHoursVerified" >= 0 and "spotCheckMonthlyBudgetCents" >= 0 and "spotCheckToleranceBasisPoints" >= 0 and "settlementConfirmations" >= 0 and "largeDepositConfirmations" >= 0 and "largeDepositThresholdCents" >= 0 and "hostPayoutMinimumCents" >= 0 and "minimumDepositCents" >= 0 and "storageMicroUsdPerGibMonth" >= 0 and "relayFeeMarginBasisPoints" >= 0) not valid;`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_basis_points" check ("verifiedMinimumUptimeBasisPoints" <= 10000 and "spotCheckToleranceBasisPoints" <= 10000) not valid;`);
  }

}
