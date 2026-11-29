import { Migration } from '@mikro-orm/migrations';

export class Migration20261129163901 extends Migration {

  override name = 'Migration20261129163901';

  override up(): void | Promise<void> {
    this.addSql(`delete from "signature_audit";`);
    this.addSql(`delete from "payment_channel_refund";`);
    this.addSql(`delete from "claim_attempt";`);
    this.addSql(`delete from "settlement_transaction";`);
    this.addSql(`delete from "host_settlement";`);
    this.addSql(`delete from "payment_channel_charge";`);
    this.addSql(`delete from "payment_voucher";`);
    this.addSql(`delete from "payment_channel";`);
    this.addSql(`delete from "escrow_event";`);
    this.addSql(`delete from "escrow_account";`);
    this.addSql(`delete from "escrow_signer";`);
    this.addSql(`delete from "escrow_auto_top_up";`);
    this.addSql(`delete from "escrow_claims_freeze";`);
    this.addSql(`delete from "delegated_signer";`);
    this.addSql(`delete from "settlement_chain_cursor";`);
    this.addSql(`truncate table "billing_ledger_entry", "billing_ledger_transaction";`);
    this.addSql(`update "auto_top_up" set "enabled" = false;`);
  }

}
