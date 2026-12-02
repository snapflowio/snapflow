import { Migration } from '@mikro-orm/migrations';

export class Migration20261130211119 extends Migration {

  override name = 'Migration20261130211119';

  override up(): void | Promise<void> {
    this.addSql(`alter table "payment_wallet" add "linkedByUserId" uuid null;`);
    this.addSql(`update "payment_wallet" "wallet" set "linkedByUserId" = "owned"."userId" from "user_wallet" "owned" where "owned"."safeAddress" = "wallet"."address" and "owned"."userId" is not null;`);
    this.addSql(`alter table "payment_wallet" add constraint "FK_payment_wallet_linked_by_user" foreign key ("linkedByUserId") references "user" ("id") on update no action on delete cascade not valid;`);

    this.addSql(`alter table "sandbox_custom_domain" add "ownershipToken" uuid null, add "ownershipVerifiedAt" timestamptz(3) null;`);
    this.addSql(`update "sandbox_custom_domain" set "ownershipToken" = gen_random_uuid();`);
    this.addSql(`update "sandbox_custom_domain" set "ownershipVerifiedAt" = coalesce("activatedAt", "createdAt") where "providerId" is not null or "state" <> 'pending';`);
    this.addSql(`alter table "sandbox_custom_domain" alter column "ownershipToken" set default gen_random_uuid();`);
    this.addSql(`alter table "sandbox_custom_domain" add constraint "CHK_sandbox_custom_domain_ownership_token" check ("ownershipToken" is not null) not valid;`);

    this.addSql(`alter table "sandbox_billable_usage" add "evidenceHeldAt" timestamptz(3) null;`);
  }

}
