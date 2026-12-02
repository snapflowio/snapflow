import { Migration } from '@mikro-orm/migrations';

export class Migration20261130211120 extends Migration {

  override name = 'Migration20261130211120';

  override isTransactional(): boolean {
    return false;
  }

  override up(): void | Promise<void> {
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "payment_wallet" validate constraint "FK_payment_wallet_linked_by_user";`);

    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "sandbox_custom_domain" validate constraint "CHK_sandbox_custom_domain_ownership_token";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts, adding-not-nullable-field
alter table "sandbox_custom_domain" alter column "ownershipToken" set not null;`);
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "sandbox_custom_domain" drop constraint if exists "CHK_sandbox_custom_domain_ownership_token";`);

    this.addSql(`create unique index concurrently if not exists "UQ_sandbox_custom_domain_organization_hostname" on "sandbox_custom_domain" ("organizationId", "hostname");`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "sandbox_custom_domain" add constraint "UQ_sandbox_custom_domain_organization_hostname" unique using index "UQ_sandbox_custom_domain_organization_hostname";`);
    this.addSql(`create unique index concurrently if not exists "UQ_sandbox_custom_domain_owned_hostname" on "sandbox_custom_domain" ("hostname") where "ownershipVerifiedAt" is not null;`);
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "sandbox_custom_domain" drop constraint if exists "UQ_sandbox_custom_domain_hostname";`);
  }

}
