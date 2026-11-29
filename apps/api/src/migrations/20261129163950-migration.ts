import { Migration } from '@mikro-orm/migrations';

export class Migration20261129163950 extends Migration {

  override name = 'Migration20261129163950';

  override up(): void | Promise<void> {
    this.addSql(`alter table "escrow_account" validate constraint "CHK_escrow_account_payout_change";`);
    this.addSql(`alter table "settings" validate constraint "CHK_settings_non_negative";`);
    this.addSql(`alter table "payment_channel" validate constraint "CHK_payment_channel_amounts";`);
    this.addSql(`alter table "payment_channel" validate constraint "CHK_payment_channel_voucher_error";`);
    this.addSql(`alter table "host_settlement" validate constraint "CHK_host_settlement_status";`);
    this.addSql(`alter table "escrow_event" validate constraint "CHK_escrow_event_kind";`);
    this.addSql(`alter table "settlement_transaction" validate constraint "CHK_settlement_transaction_kind";`);
  }

}
