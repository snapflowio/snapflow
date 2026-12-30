import { Migration } from '@mikro-orm/migrations';

export class Migration20261230183811 extends Migration {

  override name = 'Migration20261230183811';

  override up(): void | Promise<void> {
    this.addSql(`alter table "user" add "lastLoginAt" timestamptz(3) null;`);
    this.addSql(`update "user" set "lastLoginAt" = login."lastLoginAt" from (select "userId", max("createdAt") as "lastLoginAt" from "session" where "impersonatedBy" is null group by "userId") as login where login."userId" = "user"."id";`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "user" drop column "lastLoginAt";`);
  }

}
