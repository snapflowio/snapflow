import { Migration } from '@mikro-orm/migrations';

export class Migration20261130160924 extends Migration {

  override name = 'Migration20261130160924';

  override up(): void | Promise<void> {
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "exposure_network_usage" drop constraint "FK_exposure_network_usage_period";`);
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "machine_usage_receipt" drop constraint "FK_machine_usage_receipt_network_period";`);
    this.addSql(`-- squawk-ignore ban-drop-table
drop table if exists "exposure_network_usage" cascade;`);
    this.addSql(`-- squawk-ignore ban-drop-table
drop table if exists "network_usage_period" cascade;`);
    this.addSql(`-- squawk-ignore ban-drop-column
alter table "machine_usage_receipt" drop column "networkPeriodId";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "api_idempotency_record" drop column "fingerprintSchemaVersion";`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "audit_log" drop constraint "CHK_audit_log_actor_type";`);
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "audit_log" drop constraint "CHK_audit_log_credential_type";`);
    this.addSql(`update "audit_log" set "actorType" = 'system', "credentialType" = 'system' where "statusCode" is null and ("actorType" = 'health_check' or "credentialType" = 'health_key');`);
    this.addSql(`alter table "audit_log" add constraint "CHK_audit_log_actor_type" check ("actorType" in ('human', 'machine', 'edge', 'system')) not valid;`);
    this.addSql(`alter table "audit_log" add constraint "CHK_audit_log_credential_type" check ("credentialType" in ('session', 'api_key', 'machine_dpop', 'edge_session', 'system')) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "network_edge" drop column "lastFailureAt", drop column "lastFailureReason";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "realtime_outbox_event" drop column "aggregateId";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "sanctions_pending_alert" drop column "paymentWalletId";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "user" drop column "keyPair", drop column "publicKeys";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "organization" drop column "quotaTierChangedAt";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "snapshot" drop column "hideFromUsers";`);
    this.addSql(`update "snapshot" set "size" = null where "size" < 0;`);
    this.addSql(`alter table "snapshot" add constraint "CHK_snapshot_size_non_negative" check ("size" >= 0) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "settings" drop constraint "CHK_settings_basis_points";`);
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "settings" drop constraint "CHK_settings_non_negative";`);
    this.addSql(`-- squawk-ignore ban-drop-column
alter table "settings" drop column "listingMinimumDiskRandomReadIops", drop column "listingMinimumDiskSequentialMibps", drop column "listingMinimumDownlinkMbps", drop column "listingMinimumUplinkMbps", drop column "spotCheckIntervalHoursCommunity", drop column "spotCheckIntervalHoursVerified", drop column "spotCheckToleranceBasisPoints", drop column "verifiedMinimumListedDays", drop column "verifiedMinimumSpotChecks", drop column "verifiedMinimumUptimeBasisPoints";`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_non_negative" check ("maxCpuPerSandbox" >= 0 and "maxMemoryPerSandbox" >= 0 and "maxDiskPerSandbox" >= 0 and "spotCheckMonthlyBudgetCents" >= 0 and "settlementConfirmations" >= 0 and "largeDepositConfirmations" >= 0 and "largeDepositThresholdCents" >= 0 and "hostPayoutMinimumCents" >= 0 and "minimumDepositCents" >= 0 and "storageMicroUsdPerGibMonth" >= 0 and "relayFeeMarginBasisPoints" >= 0) not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "organization_limits" drop column "snapshot_deactivation_timeout_minutes";`);
    this.addSql(`-- squawk-ignore ban-drop-not-null
alter table "organization_limits" alter column "max_cpu_per_sandbox" drop not null, alter column "max_memory_per_sandbox" drop not null, alter column "max_disk_per_sandbox" drop not null, alter column "sandboxLimitedNetworkEgress" drop not null;`);
    this.addSql(`update "organization_limits" "limits" set "max_cpu_per_sandbox" = null from "settings" where "limits"."max_cpu_per_sandbox" = "settings"."maxCpuPerSandbox";`);
    this.addSql(`update "organization_limits" "limits" set "max_memory_per_sandbox" = null from "settings" where "limits"."max_memory_per_sandbox" = "settings"."maxMemoryPerSandbox";`);
    this.addSql(`update "organization_limits" "limits" set "max_disk_per_sandbox" = null from "settings" where "limits"."max_disk_per_sandbox" = "settings"."maxDiskPerSandbox";`);
    this.addSql(`update "organization_limits" "limits" set "sandboxLimitedNetworkEgress" = null from "settings" where "limits"."sandboxLimitedNetworkEgress" = "settings"."sandboxDefaultLimitedNetworkEgress";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "machine" drop column "tierChangedAt";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "machine_assessment" drop column "historicalSampleSize";`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "machine_spot_check" drop column "canaryMeasuredEgressBytes", drop column "canaryMeasuredIngressBytes";`);

    this.addSql(`delete from "machine_reliability_event" "event" using "job" where "event"."jobId" = "job"."id" and "job"."machineId" is not null and not exists (select 1 from "machine" where "machine"."id" = "job"."machineId");`);
    this.addSql(`delete from "machine_qualification_challenge" "challenge" using "job" where "challenge"."jobId" = "job"."id" and "job"."machineId" is not null and not exists (select 1 from "machine" where "machine"."id" = "job"."machineId");`);
    this.addSql(`delete from "job" where "machineId" is not null and not exists (select 1 from "machine" where "machine"."id" = "job"."machineId");`);
    this.addSql(`alter table "job" add constraint "FK_job_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade not valid;`);

    this.addSql(`delete from "machine_snapshot_target" where not exists (select 1 from "machine" where "machine"."id" = "machine_snapshot_target"."machineId");`);
    this.addSql(`alter table "machine_snapshot_target" add constraint "FK_machine_snapshot_target_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade not valid;`);

    this.addSql(`delete from "snapshot_machine" where not exists (select 1 from "machine" where "machine"."id" = "snapshot_machine"."machineId");`);
    this.addSql(`alter table "snapshot_machine" add constraint "FK_snapshot_machine_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-column
alter table "sandbox" drop column "city", drop column "continent", drop column "country";`);
    this.addSql(`update "sandbox" set "machineId" = null, "runtimeLifecycle" = null where "machineId" is not null and not exists (select 1 from "machine" where "machine"."id" = "sandbox"."machineId");`);
    this.addSql(`update "sandbox" set "prevMachineId" = null where "prevMachineId" is not null and not exists (select 1 from "machine" where "machine"."id" = "sandbox"."prevMachineId");`);
    this.addSql(`alter table "sandbox" add constraint "FK_sandbox_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete set null not valid;`);
    this.addSql(`alter table "sandbox" add constraint "FK_sandbox_prev_machine" foreign key ("prevMachineId") references "machine" ("id") on update no action on delete set null not valid;`);

    this.addSql(`delete from "ssh_access";`);
    this.addSql(`-- squawk-ignore adding-required-field
alter table "ssh_access" add "placementId" uuid not null;`);
    this.addSql(`alter table "ssh_access" add constraint "FK_ssh_access_placement" foreign key ("placementId") references "sandbox_placement" ("id") on update no action on delete cascade not valid;`);
    this.addSql(`-- squawk-ignore changing-column-type
alter table "ssh_access" alter column "expiresAt" type timestamptz(3) using "expiresAt" at time zone 'UTC', alter column "createdAt" type timestamptz(3) using "createdAt" at time zone 'UTC', alter column "updatedAt" type timestamptz(3) using "updatedAt" at time zone 'UTC';`);

    this.addSql(`delete from "verification_review" where "kind" = 'network_meter_mismatch';`);
    this.addSql(`delete from "verification_review" "duplicate" using "verification_review" "kept" where "duplicate"."machineId" = "kept"."machineId" and "duplicate"."kind" = "kept"."kind" and "duplicate"."referenceId" = "kept"."referenceId" and ("duplicate"."openedAt", "duplicate"."id") > ("kept"."openedAt", "kept"."id");`);
    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "verification_review" drop constraint "CHK_verification_review_kind";`);
    this.addSql(`alter table "verification_review" add constraint "CHK_verification_review_kind" check ("kind" in ('spot_check_failed', 'fingerprint_conflict', 'benchmark_regression', 'network_meter_inflated')) not valid;`);

    this.addSql(`update "volume" set "activeMachineId" = null where "activeMachineId" is not null and not exists (select 1 from "machine" where "machine"."id" = "volume"."activeMachineId");`);
    this.addSql(`update "volume" set "homeMachineId" = null where "homeMachineId" is not null and not exists (select 1 from "machine" where "machine"."id" = "volume"."homeMachineId");`);
    this.addSql(`alter table "volume" add constraint "FK_volume_active_machine" foreign key ("activeMachineId") references "machine" ("id") on update no action on delete set null not valid;`);
    this.addSql(`alter table "volume" add constraint "FK_volume_home_machine" foreign key ("homeMachineId") references "machine" ("id") on update no action on delete set null not valid;`);

    this.addSql(`-- squawk-ignore ban-drop-constraint
alter table "volume_backup" drop constraint "CHK_volume_backup_data_key_envelope_version";`);
    this.addSql(`-- squawk-ignore ban-drop-column
alter table "volume_backup" drop column "dataKeyEnvelopeVersion";`);
  }

}
