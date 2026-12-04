import { Migration } from '@mikro-orm/migrations';

export class Migration20261204035133 extends Migration {

  override name = 'Migration20261204035133';

  override isTransactional(): boolean {
    return false;
  }

  override up(): void | Promise<void> {
    this.addSql(`create index concurrently if not exists "IDX_audit_log_user_created" on "audit_log" ("userId", "createdAt", "id") where "userId" is not null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`drop index concurrently if exists "IDX_audit_log_user_created";`);
  }

}
