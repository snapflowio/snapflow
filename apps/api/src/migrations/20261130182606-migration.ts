import { Migration } from '@mikro-orm/migrations';

export class Migration20261130182606 extends Migration {

  override name = 'Migration20261130182606';

  override isTransactional(): boolean {
    return false;
  }

  override up(): void | Promise<void> {
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "settings" validate constraint "CHK_settings_non_negative";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "settings" validate constraint "CHK_settings_basis_points";`);
  }

}
