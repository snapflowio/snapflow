import { Migration } from '@mikro-orm/migrations';

export class Migration20261201064924 extends Migration {

  override name = 'Migration20261201064924';

  override isTransactional(): boolean {
    return false;
  }

  override up(): void | Promise<void> {
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "payment_channel" validate constraint "CHK_payment_channel_voucher_error";`);

    this.addSql(`create unique index concurrently if not exists "UQ_ssh_access_token_hash" on "ssh_access" ("tokenHash");`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "ssh_access" add constraint "UQ_ssh_access_token_hash" unique using index "UQ_ssh_access_token_hash";`);
  }

}
