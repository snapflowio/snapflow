import { Migration } from '@mikro-orm/migrations';

export class Migration20261130082323 extends Migration {

  override name = 'Migration20261130082323';

  override up(): void | Promise<void> {
    this.addSql(`alter table "machine" add "updateSlotGrantedAt" timestamptz(3) null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "machine" drop column "updateSlotGrantedAt";`);
  }

}
