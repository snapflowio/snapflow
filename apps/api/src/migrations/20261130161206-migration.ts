import { Migration } from '@mikro-orm/migrations';

export class Migration20261130161206 extends Migration {

  override name = 'Migration20261130161206';

  override isTransactional(): boolean {
    return false;
  }

  override up(): void | Promise<void> {
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "snapshot" validate constraint "CHK_snapshot_size_non_negative";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "settings" validate constraint "CHK_settings_non_negative";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "verification_review" validate constraint "CHK_verification_review_kind";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "job" validate constraint "FK_job_machine";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "machine_snapshot_target" validate constraint "FK_machine_snapshot_target_machine";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "snapshot_machine" validate constraint "FK_snapshot_machine_machine";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "sandbox" validate constraint "FK_sandbox_machine";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "sandbox" validate constraint "FK_sandbox_prev_machine";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "ssh_access" validate constraint "FK_ssh_access_placement";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "volume" validate constraint "FK_volume_active_machine";`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "volume" validate constraint "FK_volume_home_machine";`);

    this.addSql(`drop index concurrently if exists "snapshot_state_idx";`);
    this.addSql(`drop index concurrently if exists "IDX_machine_organization";`);
    this.addSql(`drop index concurrently if exists "IDX_machine_state_unschedulable";`);
    this.addSql(`drop index concurrently if exists "IDX_job_machine_status_available";`);
    this.addSql(`drop index concurrently if exists "job_machineId_status_index";`);
    this.addSql(`drop index concurrently if exists "docker_registry_organizationId_registryType_index";`);
    this.addSql(`drop index concurrently if exists "IDX_sandbox_organization";`);

    this.addSql(`create index concurrently if not exists "IDX_machine_withdrawn_worker" on "machine" ("id") where "withdrawnAt" is not null and "state" <> 'decommissioned';`);
    this.addSql(`create index concurrently if not exists "IDX_sandbox_placement_sandbox_placed" on "sandbox_placement" ("sandboxId", "placedAt");`);
    this.addSql(`create index concurrently if not exists "IDX_secret_delivery_event_sandbox" on "secret_delivery_event" ("sandboxId");`);
    this.addSql(`create index concurrently if not exists "IDX_secret_delivery_event_session" on "secret_delivery_event" ("machineSessionId");`);
    this.addSql(`create index concurrently if not exists "IDX_machine_usage_receipt_session" on "machine_usage_receipt" ("sessionId");`);
    this.addSql(`create index concurrently if not exists "IDX_machine_spot_check_sandbox" on "machine_spot_check" ("sandboxId");`);
    this.addSql(`create index concurrently if not exists "IDX_machine_reliability_event_sandbox" on "machine_reliability_event" ("sandboxId") where "sandboxId" is not null;`);
    this.addSql(`create index concurrently if not exists "IDX_machine_reliability_event_job" on "machine_reliability_event" ("jobId") where "jobId" is not null;`);
    this.addSql(`create index concurrently if not exists "IDX_sandbox_custom_domain_sandbox" on "sandbox_custom_domain" ("sandboxId");`);
    this.addSql(`create index concurrently if not exists "IDX_placement_price_sandbox" on "placement_price" ("sandboxId");`);
    this.addSql(`create index concurrently if not exists "IDX_sandbox_billable_usage_sandbox" on "sandbox_billable_usage" ("sandboxId");`);

    this.addSql(`create unique index concurrently if not exists "UQ_ssh_access_token" on "ssh_access" ("token");`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "ssh_access" add constraint "UQ_ssh_access_token" unique using index "UQ_ssh_access_token";`);
    this.addSql(`create unique index concurrently if not exists "UQ_ssh_access_sandbox" on "ssh_access" ("sandboxId");`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "ssh_access" add constraint "UQ_ssh_access_sandbox" unique using index "UQ_ssh_access_sandbox";`);
    this.addSql(`create unique index concurrently if not exists "UQ_verification_review_reference" on "verification_review" ("machineId", "kind", "referenceId");`);
    this.addSql(`-- squawk-ignore prefer-robust-stmts
alter table "verification_review" add constraint "UQ_verification_review_reference" unique using index "UQ_verification_review_reference";`);
  }

}
