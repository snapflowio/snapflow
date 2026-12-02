import { Migration } from '@mikro-orm/migrations';

export class Migration20261201064923 extends Migration {

  override name = 'Migration20261201064923';

  override up(): void | Promise<void> {
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "payment_channel" drop constraint "CHK_payment_channel_voucher_error";`);
    this.addSql(`alter table "payment_channel" add constraint "CHK_payment_channel_voucher_error" check ("voucherError" is null or "voucherError" in ('customer_balance', 'signer_cap', 'signer_budget', 'signer_missing', 'signer_thawing', 'signer_revoked', 'signer_expired', 'signer_scope', 'monthly_budget', 'host_key_retired')) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "ssh_access" drop constraint "UQ_ssh_access_token";`);
    this.addSql(`-- squawk-ignore renaming-column
alter table "ssh_access" rename column "token" to "tokenHash";`);
    this.addSql(`update "ssh_access" set "tokenHash" = encode(sha256(convert_to("tokenHash", 'UTF8')), 'hex');`);

    this.addSql(`alter table "wallet_transaction" add "relayAttempts" integer not null default 0, add "relayAttemptedAt" timestamptz(3) null;`);
  }

}
