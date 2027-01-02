import { Migration } from '@mikro-orm/migrations';

export class Migration20270101040337 extends Migration {

  override name = 'Migration20270101040337';

  override up(): void | Promise<void> {
    this.addSql(`alter table "environment" add "acceptsContainerIsolation" boolean not null default false;`);
    this.addSql(`alter table "environment" alter column "placement" set default '{"locations":[],"interruptible":false,"allowContainerIsolation":false}';`);

    this.addSql(`alter table "service" add "acceptsContainerIsolation" boolean not null default false;`);

    this.addSql(`alter table "volume_backup" add "hostMounted" boolean not null default false;`);

    this.addSql(`alter table "workload" add "placementAllowsContainerIsolation" boolean not null default false;`);

    this.addSql(`update "environment" set "placement" = "placement" || '{"allowContainerIsolation":false}'::jsonb;`);
    this.addSql(`update "service" set "placementOverride" = "placementOverride" || '{"allowContainerIsolation":false}'::jsonb where "placementOverride" is not null;`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "environment" drop column "acceptsContainerIsolation";`);
    this.addSql(`alter table "environment" alter column "placement" set default '{"locations":[],"interruptible":false}';`);

    this.addSql(`alter table "service" drop column "acceptsContainerIsolation";`);

    this.addSql(`alter table "volume_backup" drop column "hostMounted";`);

    this.addSql(`alter table "workload" drop column "placementAllowsContainerIsolation";`);

    this.addSql(`update "environment" set "placement" = "placement" - 'allowContainerIsolation';`);
    this.addSql(`update "service" set "placementOverride" = "placementOverride" - 'allowContainerIsolation' where "placementOverride" is not null;`);
  }

}
