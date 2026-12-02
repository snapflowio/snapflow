import { Migration } from '@mikro-orm/migrations';

export class Migration20261130174110 extends Migration {

  override name = 'Migration20261130174110';

  override up(): void | Promise<void> {
    this.addSql(`alter table "job" add "registrySources" jsonb null;`);

    this.addSql(`alter table "sandbox" add "backupErrorCode" text null, add "stateChangedAt" timestamptz(3) not null default now();`);
    this.addSql(`update "sandbox" set "stateChangedAt" = "updatedAt";`);
    this.addSql(`alter table "sandbox" add constraint "sandbox_backupErrorCode_check" check ("backupErrorCode" in ('unspecified', 'none', 'invalid_request', 'stale_assignment', 'not_found', 'image_invalid', 'image_unavailable', 'snapshot_corrupt', 'platform_bundle_fetch_failed', 'platform_bundle_mount_failed', 'platform_component_not_found', 'platform_component_not_executable', 'guest_authentication_failed', 'runtime_unavailable', 'guest_not_ready', 'host_io_failed', 'runtime_missing', 'insufficient_capacity', 'cancelled', 'deadline_exceeded', 'unknown', 'machine_busy')) not valid;`);
    this.addSql(`update "sandbox" set "backupErrorCode" = case when "backupErrorReason" ilike '%Backup timed out after 2 hours%' then 'deadline_exceeded' when "backupErrorReason" ilike '%received unexpected HTTP status%' then 'image_unavailable' else 'runtime_unavailable' end where "backupState" = 'error' and "backupErrorReason" ilike any (array['%connect ECONNREFUSED%', '%received unexpected HTTP status%', '%read: connection reset by peer%', '%Backup timed out after 2 hours%']);`);

    this.addSql(`update "placement_price" "price" set "endedAt" = now(), "endReason" = 'destroyed' from "sandbox" where "sandbox"."id" = "price"."sandboxId" and "sandbox"."state" = 'destroyed' and "price"."endedAt" is null;`);
    this.addSql(`update "placement_billing_authorization" "authorization" set "releasedAt" = now() from "sandbox" where "sandbox"."id" = "authorization"."sandboxId" and "sandbox"."state" = 'destroyed' and "authorization"."releasedAt" is null;`);
    this.addSql(`update "sandbox_placement" "placement" set "releasedAt" = now(), "releaseReason" = 'destroyed' from "sandbox" where "sandbox"."id" = "placement"."sandboxId" and "sandbox"."state" = 'destroyed' and "placement"."releasedAt" is null;`);
    this.addSql(`update "volume" set "activeAttachmentId" = null, "activeMachineId" = null, "fencingToken" = null from "sandbox" where "sandbox"."id" = "volume"."activeAttachmentId"::text and "sandbox"."state" = 'destroyed';`);

    this.addSql(`update "machine_spot_check" set "state" = 'aborted', "completedAt" = now() where "state" in ('scheduled', 'running') and "id" not in (select distinct on ("machineId") "id" from "machine_spot_check" where "state" in ('scheduled', 'running') order by "machineId", "state" = 'running' desc, "scheduledAt", "id");`);
  }

}
