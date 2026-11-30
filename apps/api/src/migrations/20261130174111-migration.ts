import { Migration } from '@mikro-orm/migrations';

export class Migration20261130174111 extends Migration {

  override name = 'Migration20261130174111';

  override isTransactional(): boolean {
    return false;
  }

  override up(): void | Promise<void> {
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "sandbox" validate constraint "sandbox_backupErrorCode_check";`);

    this.addSql(`drop index concurrently if exists "IDX_webhook_endpoint_disabled_notice_pending";`);

    this.addSql(`create unique index concurrently if not exists "UQ_machine_spot_check_open" on "machine_spot_check" ("machineId") where "state" in ('scheduled', 'running');`);
  }

}
