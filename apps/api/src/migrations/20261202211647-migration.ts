import { Migration } from '@mikro-orm/migrations';

export class Migration20261202211647 extends Migration {

  override name = 'Migration20261202211647';

  override up(): void | Promise<void> {
    this.addSql(`-- squawk-ignore ban-drop-column
alter table "escrow_auto_top_up" drop column "relayerAddress";`);
    this.addSql(`alter table "escrow_auto_top_up" add "termsSetAt" timestamptz(3) not null default now();`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "auto_top_up" drop constraint "CHK_auto_top_up_settings";`);
    this.addSql(`-- squawk-ignore ban-drop-column
alter table "auto_top_up" drop column "amountMicroUsd", drop column "enabled", drop column "lastError", drop column "maxRelayFeeMicroUsd", drop column "thresholdMicroUsd", drop column "timesPerDay";`);
    this.addSql(`update "auto_top_up" set "lastFailedAt" = null;`);
    this.addSql(`alter table "auto_top_up" add "pausedAt" timestamptz(3) null, add "failure" varchar null;`);
    this.addSql(`alter table "auto_top_up" add constraint "CHK_auto_top_up_failure" check ("failure" in ('allowance_too_low', 'balance_too_low', 'relay_fee_above_cap', 'reverted', 'transaction_failed')) not valid;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "auto_top_up" drop constraint "CHK_auto_top_up_failure";`);
    this.addSql(`alter table "auto_top_up" drop column "pausedAt", drop column "failure";`);
    this.addSql(`alter table "auto_top_up" add "amountMicroUsd" numeric(40,0) not null, add "enabled" boolean not null, add "lastError" text null, add "maxRelayFeeMicroUsd" numeric(40,0) not null, add "thresholdMicroUsd" numeric(40,0) not null, add "timesPerDay" int not null;`);
    this.addSql(`alter table "auto_top_up" add constraint "CHK_auto_top_up_settings" check ("thresholdMicroUsd" > 0 and "amountMicroUsd" > "maxRelayFeeMicroUsd" and "maxRelayFeeMicroUsd" >= 0 and "timesPerDay" > 0);`);

    this.addSql(`alter table "escrow_auto_top_up" drop column "termsSetAt";`);
    this.addSql(`alter table "escrow_auto_top_up" add "relayerAddress" varchar(42) not null;`);
  }

}
