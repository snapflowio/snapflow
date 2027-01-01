import { Migration } from '@mikro-orm/migrations';

export class Migration20270101040337 extends Migration {

  override name = 'Migration20270101040337';

  override up(): void | Promise<void> {
    this.addSql(`alter table "environment" alter column "placement" set default '{"locations":[],"interruptible":false,"allowContainerIsolation":false}';`);

    this.addSql(`alter table "workload" add "placementContainerIsolation" boolean not null default false;`);

    this.addSql(`update "environment" set "placement" = "placement" || '{"allowContainerIsolation":false}'::jsonb;`);
    this.addSql(`update "service" set "placementOverride" = "placementOverride" || '{"allowContainerIsolation":false}'::jsonb where "placementOverride" is not null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "environment" alter column "placement" set default '{"locations":[],"interruptible":false}';`);

    this.addSql(`alter table "workload" drop column "placementContainerIsolation";`);

    this.addSql(`update "environment" set "placement" = "placement" - 'allowContainerIsolation';`);
    this.addSql(`update "service" set "placementOverride" = "placementOverride" - 'allowContainerIsolation' where "placementOverride" is not null;`);
  }

}
