import { Migration } from '@mikro-orm/migrations';

export class Migration20261225013506 extends Migration {

  override name = 'Migration20261225013506';

  override up(): void | Promise<void> {
    this.addSql(`create extension if not exists "pg_trgm";`);
    this.addSql(`create type "continent_enum" as enum ('africa', 'asia', 'europe', 'north-america', 'oceania', 'south-america');`);
    this.addSql(`create type "user_role_enum" as enum ('admin', 'user');`);
    this.addSql(`create type "user_access_status_enum" as enum ('pending', 'approved', 'rejected');`);
    this.addSql(`create type "user_onboarding_goal_enum" as enum ('deploy', 'sandboxes', 'host');`);
    this.addSql(`create type "user_onboarding_step_enum" as enum ('goal', 'runtime', 'first-run', 'done');`);
    this.addSql(`create type "snapshot_state_enum" as enum ('building', 'capturing', 'pending', 'pulling', 'active', 'inactive', 'error', 'build_failed', 'removing');`);
    this.addSql(`create type "machine_state_enum" as enum ('initializing', 'ready', 'draining', 'failed', 'disabled', 'decommissioned', 'unresponsive', 'revoked');`);
    this.addSql(`create type "snapshot_machine_state_enum" as enum ('present', 'pulling', 'failed');`);
    this.addSql(`create type "machine_snapshot_target_reason_enum" as enum ('origin', 'build_cache', 'rollout');`);
    this.addSql(`create type "job_status_enum" as enum ('pending', 'in_progress', 'completed', 'failed');`);
    this.addSql(`create type "job_resourcetype_enum" as enum ('workload', 'snapshot', 'volume', 'machine', 'deployment');`);
    this.addSql(`create type "job_projection_status_enum" as enum ('not_required', 'pending', 'processing', 'applied', 'failed');`);
    this.addSql(`create type "workload_owner_kind_enum" as enum ('sandbox', 'service', 'preview', 'build', 'spot_check');`);
    this.addSql(`create type "volume_backup_state_enum" as enum ('none', 'pending', 'completed', 'error');`);
    this.addSql(`create type "volume_state_enum" as enum ('ready', 'pending_delete', 'deleting', 'resizing', 'restoring', 'deleted', 'released', 'restore_failed');`);
    this.addSql(`create type "workload_mode_enum" as enum ('ephemeral', 'standard');`);
    this.addSql(`create type "workload_state_enum" as enum ('creating', 'restoring', 'destroyed', 'destroying', 'started', 'stopped', 'starting', 'stopping', 'error', 'build_failed', 'pending_build', 'pending_placement', 'building_snapshot', 'unknown', 'archived', 'archiving', 'resizing', 'snapshotting', 'forking', 'pausing', 'paused', 'resuming', 'machine_unavailable');`);
    this.addSql(`create type "workload_desiredstate_enum" as enum ('destroyed', 'started', 'stopped', 'archived', 'paused');`);
    this.addSql(`create type "workload_termination_reason_enum" as enum ('completed', 'failed', 'graceful-stopped', 'killed-after-grace', 'oom-killed', 'force-stopped', 'crashed');`);
    this.addSql(`create type "workload_backupstate_enum" as enum ('none', 'pending', 'in_progress', 'completed', 'error');`);
    this.addSql(`create type "workload_lifecycle_enum" as enum ('started', 'stopped', 'paused', 'destroyed');`);
    this.addSql(`create type "workload_runtime_state_enum" as enum ('creating', 'started', 'stopped', 'paused', 'destroyed', 'error', 'missing');`);
    this.addSql(`create table "abuse_hostname" ("id" uuid not null default gen_random_uuid(), "hostname" varchar not null, "kind" varchar not null, "workloadId" varchar not null, "organizationId" uuid not null, "exposureId" uuid null, "assignedAt" timestamptz(3) not null, "releasedAt" timestamptz(3) null, constraint "abuse_hostname_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_abuse_hostname_workload" on "abuse_hostname" ("workloadId");`);
    this.addSql(`alter table "abuse_hostname" add constraint "UQ_abuse_hostname_assignment" unique ("hostname", "workloadId");`);

    this.addSql(`create table "account_closure" ("userId" uuid not null, "contractEndedAt" timestamptz(3) null, "exportUntil" timestamptz(3) null, "scheduledAt" timestamptz(3) null, "expiresAt" timestamptz(3) null, "destinationAddress" varchar(42) null, "deletingAt" timestamptz(3) null, "deletionAttemptId" uuid null, "email" varchar null, "forfeitMicroUsd" numeric(40,0) null, "forfeitAcceptedAt" timestamptz(3) null, constraint "account_closure_userId_pk" primary key ("userId"));`);

    this.addSql(`create table "api_idempotency_record" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "principalType" varchar not null, "principalId" varchar not null, "method" varchar(16) not null, "routeTemplate" varchar(512) not null, "keyDigest" varchar not null, "requestFingerprint" varchar not null, "state" varchar not null, "resourceType" varchar(128) null, "resourceId" varchar null, "responseStatus" smallint null, "responseHeaders" jsonb null, "responseBody" jsonb null, "sensitiveResponseEnvelope" text null, "terminalProblem" jsonb null, "completedAt" timestamptz(3) null, "expiresAt" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "api_idempotency_record_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_api_idempotency_expiry" on "api_idempotency_record" ("expiresAt");`);
    this.addSql(`create unique index "UQ_api_idempotency_request" on "api_idempotency_record" ("organizationId", "principalType", "principalId", "method", "routeTemplate", "keyDigest");`);

    this.addSql(`create table "audit_log" ("id" uuid not null default gen_random_uuid(), "actorId" varchar not null, "actorType" varchar not null, "actorDisplayName" varchar null, "actorEmail" varchar null, "credentialType" varchar not null, "credentialId" varchar null, "impersonatedBy" varchar null, "organizationId" uuid null, "staffAction" boolean not null default false, "userId" uuid null, "action" varchar not null, "targetType" varchar null, "targetId" varchar null, "statusCode" integer null, "errorMessage" varchar null, "ipAddress" varchar null, "userAgent" text null, "source" varchar null, "metadata" jsonb null, "createdAt" timestamptz(3) not null default now(), constraint "audit_log_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_audit_log_dangling" on "audit_log" ("createdAt", "id") where "statusCode" is null;`);
    this.addSql(`create index "IDX_audit_log_user_created" on "audit_log" ("userId", "createdAt", "id") where "userId" is not null;`);
    this.addSql(`create index "IDX_audit_log_organization_actor_created" on "audit_log" ("organizationId", "actorId", "createdAt", "id");`);
    this.addSql(`create index "audit_log_organizationId_createdAt_index" on "audit_log" ("organizationId", "createdAt", "id");`);
    this.addSql(`create index "audit_log_createdAt_index" on "audit_log" ("createdAt", "id");`);

    this.addSql(`create table "billing_ledger_account" ("id" uuid not null default gen_random_uuid(), "ownerKind" varchar not null, "ownerReference" varchar not null, "accountCode" varchar not null, "currency" varchar not null default 'USD', "createdAt" timestamptz(3) not null default now(), constraint "billing_ledger_account_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "IDX_billing_ledger_account_owner" on "billing_ledger_account" ("ownerKind", "ownerReference", "accountCode", "currency");`);

    this.addSql(`create table "billing_ledger_transaction" ("id" uuid not null default gen_random_uuid(), "sourceType" varchar not null, "sourceReference" varchar not null, "computedRevision" char(40) not null, "postingHash" varchar(64) not null, "descriptionCode" varchar not null, "effectiveAt" timestamptz(3) not null, "postedAt" timestamptz(3) not null, "metadata" jsonb not null default '{}', "createdAt" timestamptz(3) not null default now(), constraint "billing_ledger_transaction_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "IDX_billing_ledger_transaction_source" on "billing_ledger_transaction" ("sourceType", "sourceReference");`);

    this.addSql(`create table "billing_ledger_entry" ("id" uuid not null default gen_random_uuid(), "transactionId" uuid not null, "entryNumber" integer not null, "accountId" uuid not null, "side" varchar not null, "amount" numeric(40,0) not null, "createdAt" timestamptz(3) not null default now(), constraint "billing_ledger_entry_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_billing_ledger_entry_account" on "billing_ledger_entry" ("accountId", "createdAt");`);
    this.addSql(`create unique index "IDX_billing_ledger_entry_transaction" on "billing_ledger_entry" ("transactionId", "entryNumber");`);

    this.addSql(`create table "build_info" ("snapshotRef" varchar not null, "dockerfileContent" text null, "contextHashes" text null, "lastUsedAt" timestamptz(3) not null default CURRENT_TIMESTAMP, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "build_info_snapshotRef_pk" primary key ("snapshotRef"));`);

    this.addSql(`create table "collection_run" ("id" uuid not null default gen_random_uuid(), "startedAt" timestamptz(3) not null default now(), "finishedAt" timestamptz(3) null, "status" varchar not null, "claimedMicroUsd" numeric(40,0) not null, "channelCount" integer not null, "transactionIds" jsonb not null default '[]', constraint "collection_run_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_collection_run_status" on "collection_run" ("status", "startedAt");`);

    this.addSql(`create table "control_plane_liveness" ("id" uuid not null default gen_random_uuid(), "startedAt" timestamptz(3) not null, "lastSeenAt" timestamptz(3) not null, constraint "control_plane_liveness_id_pk" primary key ("id"));`);

    this.addSql(`create table "deleted_account" ("userId" uuid not null, "deletedAt" timestamptz(3) not null default now(), "forfeitedMicroUsd" numeric(40,0) null, "forfeitAcceptedAt" timestamptz(3) null, constraint "deleted_account_userId_pk" primary key ("userId"));`);

    this.addSql(`create table "network_edge" ("id" uuid not null default gen_random_uuid(), "name" varchar(64) not null, "status" varchar not null default 'enrolling', "identityPublicKey" text null, "identityKeyId" varchar(128) null, "identityKeyRegisteredAt" timestamptz(3) null, "enrollmentSecretHash" varchar(64) null, "enrollmentSecretExpiresAt" timestamptz(3) null, "enrollmentCompletedAt" timestamptz(3) null, "credentialGeneration" integer not null default 1, "publicHost" varchar(253) not null, "tunnelAddress" jsonb not null, "publicAddresses" jsonb not null, "portInventory" jsonb not null, "capacityProfile" jsonb not null, "supportedProtocols" text[] not null, "routeTableVersion" bigint not null default 0, "routeTableGeneratedAt" timestamptz(3) not null default CURRENT_TIMESTAMP, "routeTablePublishedVersion" bigint null, "routeTablePublishedDigest" char(64) null, "sessionGeneration" integer not null default 0, "usageEpoch" integer not null default 0, "sessionExpiresAt" timestamptz(3) null, "lastHeartbeatAt" timestamptz(3) null, "lastStartedAt" timestamptz(3) null, "lastReportedVersion" varchar(128) null, "lastReportedRouteTableVersion" varchar(128) null, "observedCapacity" jsonb null, "reachabilityConfirmedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "network_edge_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_network_edge_control_refresh" on "network_edge" ("routeTableGeneratedAt", "id") where "sessionExpiresAt" is not null;`);
    this.addSql(`create index "IDX_network_edge_created" on "network_edge" ("createdAt", "id");`);
    this.addSql(`create index "IDX_network_edge_status" on "network_edge" ("status");`);
    this.addSql(`create unique index "IDX_network_edge_identity_key" on "network_edge" ("identityKeyId") where "identityKeyId" is not null;`);
    this.addSql(`alter table "network_edge" add constraint "UQ_network_edge_name" unique ("name");`);

    this.addSql(`create table "network_edge_session" ("id" uuid not null default gen_random_uuid(), "edgeId" uuid not null, "generation" integer not null, "tokenHash" varchar(64) not null, "proofNonce" varchar(128) not null, "proofIssuedAt" timestamptz(3) not null, "expiresAt" timestamptz(3) not null, "replacementGraceExpiresAt" timestamptz(3) null, "revokedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "network_edge_session_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_network_edge_session_expiry" on "network_edge_session" ("expiresAt");`);
    this.addSql(`alter table "network_edge_session" add constraint "UQ_network_edge_session_proof_nonce" unique ("edgeId", "proofNonce");`);
    this.addSql(`alter table "network_edge_session" add constraint "UQ_network_edge_session_generation" unique ("edgeId", "generation");`);

    this.addSql(`create table "edge_usage_checkpoint" ("id" uuid not null default gen_random_uuid(), "edgeId" uuid not null, "usageEpoch" integer not null, "sequence" bigint not null, "previousDigest" char(64) null, "digest" char(64) not null, "edgeSessionGeneration" integer not null, "intervalStartedAt" timestamptz(3) not null, "intervalEndedAt" timestamptz(3) not null, "payload" jsonb not null, "signature" text not null, "signerPublicKey" text not null, "acceptedAt" timestamptz(3) not null default now(), constraint "edge_usage_checkpoint_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_edge_usage_checkpoint_interval" on "edge_usage_checkpoint" ("intervalEndedAt");`);
    this.addSql(`create index "IDX_edge_usage_checkpoint_accepted" on "edge_usage_checkpoint" ("acceptedAt");`);
    this.addSql(`alter table "edge_usage_checkpoint" add constraint "UQ_edge_usage_checkpoint_digest" unique ("edgeId", "digest");`);
    this.addSql(`alter table "edge_usage_checkpoint" add constraint "UQ_edge_usage_checkpoint_epoch_sequence" unique ("edgeId", "usageEpoch", "sequence");`);

    this.addSql(`create table "escrow_account" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "address" varchar(42) not null, "freeMicroUsd" numeric(40,0) not null, "pendingMicroUsd" numeric(40,0) not null, "withdrawalUnlockAt" timestamptz(3) null, "suspensionEndsAt" timestamptz(3) null, "suspensionReason" varchar null, "suspensionUsed" boolean not null default false, "depositDeniedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "escrow_account_id_pk" primary key ("id"));`);
    this.addSql(`alter table "escrow_account" add constraint "UQ_escrow_account_address" unique ("chainId", "contractAddress", "address");`);

    this.addSql(`create table "escrow_auto_sweep" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "customerAddress" varchar(42) not null, "reserveMicroUsd" numeric(40,0) not null, "minAmountMicroUsd" numeric(40,0) not null, "maxRelayFeeMicroUsd" numeric(40,0) not null, "termsSetAt" timestamptz(3) not null default now(), "lastSweptAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "escrow_auto_sweep_id_pk" primary key ("id"));`);
    this.addSql(`alter table "escrow_auto_sweep" add constraint "UQ_escrow_auto_sweep_customer" unique ("chainId", "contractAddress", "customerAddress");`);

    this.addSql(`create table "escrow_auto_top_up" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "payerAddress" varchar(42) not null, "customerAddress" varchar(42) not null, "amountMicroUsd" numeric(40,0) not null, "maxRelayFeeMicroUsd" numeric(40,0) not null, "minIntervalSeconds" integer not null, "lastTopUpAt" timestamptz(3) null, "lastTransactionHash" varchar(66) null, "termsSetAt" timestamptz(3) not null default now(), "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "escrow_auto_top_up_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_escrow_auto_top_up_customer" on "escrow_auto_top_up" ("chainId", "customerAddress");`);
    this.addSql(`alter table "escrow_auto_top_up" add constraint "UQ_escrow_auto_top_up_payer_customer" unique ("chainId", "contractAddress", "payerAddress", "customerAddress");`);

    this.addSql(`create table "escrow_contract_state" ("chainId" integer not null, "contractAddress" varchar(42) not null, "claimsFrozenSince" timestamptz(3) null, "claimsFrozenUntil" timestamptz(3) null, "claimsFrozenSeconds" bigint not null, "updatedAt" timestamptz(3) not null default now(), constraint "escrow_contract_state_chainId_contractAddress_pk" primary key ("chainId", "contractAddress"));`);

    this.addSql(`create table "escrow_signer" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "signerAddress" varchar(42) not null, "customerAddress" varchar(42) not null, "hourlyCap" numeric(40,0) not null, "pendingHourlyCap" numeric(40,0) not null, "pendingEffectiveAt" timestamptz(3) null, "available" numeric(40,0) not null, "remainder" integer not null, "budgetUpdatedAt" timestamptz(3) not null, "expiresAt" timestamptz(3) not null, "spendCap" numeric(40,0) not null, "spent" numeric(40,0) not null, "thawEndsAt" timestamptz(3) null, "revokedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "escrow_signer_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_escrow_signer_customer" on "escrow_signer" ("customerAddress");`);
    this.addSql(`alter table "escrow_signer" add constraint "UQ_escrow_signer" unique ("chainId", "contractAddress", "signerAddress");`);

    this.addSql(`create table "legal_acceptance" ("id" uuid not null default gen_random_uuid(), "userId" uuid not null, "organizationId" uuid null, "kind" varchar not null, "version" varchar not null, "textSha256" char(64) not null, "acceptedAt" timestamptz(3) not null default now(), "ipAddress" varchar null, "userAgent" text null, "method" varchar not null, "requestKey" varchar null, constraint "legal_acceptance_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_legal_acceptance_organization_kind_accepted" on "legal_acceptance" ("organizationId", "kind", "acceptedAt" desc) where "organizationId" is not null;`);
    this.addSql(`create index "IDX_legal_acceptance_user_kind_accepted" on "legal_acceptance" ("userId", "kind", "acceptedAt" desc);`);
    this.addSql(`alter table "legal_acceptance" add constraint "UQ_legal_acceptance_request_key" unique ("requestKey");`);

    this.addSql(`create table "log_chunk" ("id" uuid not null default gen_random_uuid(), "sourceKind" varchar not null, "sourceId" varchar not null, "container" varchar not null, "stream" varchar not null, "seqFrom" bigint not null, "seqTo" bigint not null, "firstAt" timestamptz(3) not null, "lastAt" timestamptz(3) not null, "objectKey" text not null, "bytes" integer not null, "compressed" boolean not null, "createdAt" timestamptz(3) not null default now(), constraint "log_chunk_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_log_chunk_object_key" on "log_chunk" ("objectKey");`);
    this.addSql(`create index "IDX_log_chunk_created_at" on "log_chunk" ("createdAt");`);
    this.addSql(`create index "IDX_log_chunk_source_seq" on "log_chunk" ("sourceKind", "sourceId", "seqTo");`);
    this.addSql(`alter table "log_chunk" add constraint "UQ_log_chunk_range" unique ("sourceKind", "sourceId", "container", "stream", "seqFrom");`);

    this.addSql(`create table "log_reservation" ("objectKey" varchar not null, "bytes" bigint not null, "expiresAt" timestamptz(3) not null, constraint "log_reservation_objectKey_pk" primary key ("objectKey"));`);
    this.addSql(`create index "IDX_log_reservation_expires_at" on "log_reservation" ("expiresAt");`);

    this.addSql(`create table "machine_workload_outcome" ("subjectKind" varchar(16) not null, "subject" varchar(71) not null, "host" varchar not null, "outcomeClass" varchar(16) not null, "lastObservedAt" timestamptz(3) not null, constraint "machine_workload_outcome_subjectKind_subject_hos_eac87_pkey" primary key ("subjectKind", "subject", "host", "outcomeClass"));`);
    this.addSql(`create index "IDX_machine_workload_outcome_observed" on "machine_workload_outcome" ("lastObservedAt");`);

    this.addSql(`create table "managed_hostname" ("id" uuid not null default gen_random_uuid(), "kind" varchar not null, "hostname" varchar(253) not null, "organizationId" uuid not null, "targetHost" varchar(253) null, "attempt" integer not null default 0, "retryAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "managed_hostname_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_managed_hostname_target" on "managed_hostname" ("targetHost");`);
    this.addSql(`create unique index "UQ_managed_hostname_custom" on "managed_hostname" ("hostname", "organizationId") where "kind" = 'custom_hostname';`);
    this.addSql(`create unique index "UQ_managed_hostname_dns_record" on "managed_hostname" ("hostname") where "kind" = 'dns_record';`);

    this.addSql(`create table "payment_history_channel" ("id" uuid not null, "chainId" integer not null, "contractAddress" varchar(42) not null, "channelId" varchar(66) not null, "kind" varchar not null, "customerOrganizationId" uuid not null, "hostOrganizationId" uuid null, "machineId" uuid null, "customerAddress" varchar(42) not null, "hostAddress" varchar(42) not null, "salt" varchar(66) not null, "chargedMicroUsd" numeric(40,0) not null, "issuedMicroUsd" numeric(40,0) not null, "signedMicroUsd" numeric(40,0) not null, "latestVoucherId" uuid null, "claimedMicroUsd" numeric(40,0) not null, "refundedMicroUsd" numeric(40,0) not null, "coveredAt" timestamptz(3) not null, "nextIssueAt" timestamptz(3) null, "voucherError" varchar null, "lastClaimedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null, "updatedAt" timestamptz(3) not null, constraint "payment_history_channel_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_payment_history_channel_host" on "payment_history_channel" ("hostOrganizationId", "createdAt");`);
    this.addSql(`create index "IDX_payment_history_channel_customer" on "payment_history_channel" ("customerOrganizationId", "createdAt");`);

    this.addSql(`create table "payment_history_claim_attempt" ("id" uuid not null, "chainId" integer not null, "contractAddress" varchar(42) not null, "transactionId" uuid not null, "paymentChannelId" uuid not null, "voucherId" uuid not null, "itemIndex" integer not null, "maxAmountMicroUsd" numeric(40,0) not null, "paidMicroUsd" numeric(40,0) null, "failure" varchar null, "createdAt" timestamptz(3) not null, constraint "payment_history_claim_attempt_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_payment_history_claim_attempt_channel" on "payment_history_claim_attempt" ("paymentChannelId", "createdAt");`);

    this.addSql(`create table "payment_history_fee_sweep" ("id" uuid not null, "chainId" integer not null, "contractAddress" varchar(42) not null, "kind" varchar not null, "transactionHash" varchar(66) not null, "relayerAddress" varchar(42) not null, "nonce" integer not null, "signedTransaction" text not null, "initialMaxFeePerGas" numeric(40,0) not null, "replacedTransactionHashes" jsonb not null, "signedAt" timestamptz(3) not null, "status" varchar not null, "walletTransactionId" uuid null, "hostSettlementId" uuid null, "hostAddress" varchar(42) null, "error" text null, "sentAt" timestamptz(3) not null, "settledAt" timestamptz(3) null, "createdAt" timestamptz(3) not null, constraint "payment_history_fee_sweep_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_payment_history_fee_sweep_sent" on "payment_history_fee_sweep" ("chainId", "sentAt");`);

    this.addSql(`create table "payment_history_host_settlement" ("id" uuid not null, "chainId" integer not null, "contractAddress" varchar(42) not null, "machineId" uuid not null, "hostAddress" varchar(42) not null, "payoutAddress" varchar(42) not null, "relayFeeMicroUsd" numeric(40,0) not null, "nonce" numeric(40,0) not null, "deadline" timestamptz(3) not null, "signature" text not null, "items" jsonb not null, "status" varchar not null, "transactionHash" varchar(66) null, "error" text null, "settledAt" timestamptz(3) null, "createdAt" timestamptz(3) not null, "updatedAt" timestamptz(3) not null, constraint "payment_history_host_settlement_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_payment_history_host_settlement_host" on "payment_history_host_settlement" ("hostAddress", "createdAt");`);
    this.addSql(`create index "IDX_payment_history_host_settlement_machine" on "payment_history_host_settlement" ("machineId", "createdAt");`);

    this.addSql(`create table "payment_history_voucher" ("id" uuid not null, "chainId" integer not null, "contractAddress" varchar(42) not null, "paymentChannelId" uuid not null, "sequence" integer not null, "cumulativeMicroUsd" numeric(40,0) not null, "timestamp" timestamptz(3) not null, "metadata" varchar(66) not null, "digest" varchar(66) not null, "signerAddress" varchar(42) null, "signature" text null, "signedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null, constraint "payment_history_voucher_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_payment_history_voucher_channel" on "payment_history_voucher" ("paymentChannelId", "sequence");`);

    this.addSql(`create table "realtime_outbox_deduplication" ("deduplicationKey" varchar not null, "createdAt" timestamptz(3) not null default now(), constraint "realtime_outbox_deduplication_deduplicationKey_pk" primary key ("deduplicationKey"));`);

    this.addSql(`create table "realtime_outbox_event" ("id" uuid not null, "topic" varchar not null, "payload" jsonb not null, "deduplicationKey" varchar not null, "status" varchar not null default 'pending', "attempts" integer not null default 0, "availableAt" timestamptz(3) not null, "lockId" uuid null, "lockedUntil" timestamptz(3) null, "publishedAt" timestamptz(3) null, "lastError" text null, "createdAt" timestamptz(3) not null, "updatedAt" timestamptz(3) not null, constraint "realtime_outbox_event_id_pk" primary key ("id"));`);
    this.addSql(`create index "realtime_outbox_event_dispatch_index" on "realtime_outbox_event" ("status", "availableAt", "createdAt");`);
    this.addSql(`alter table "realtime_outbox_event" add constraint "realtime_outbox_event_deduplication_key_unique" unique ("deduplicationKey");`);

    this.addSql(`create table "sanctioned_party" ("id" uuid not null default gen_random_uuid(), "source" varchar not null, "entryId" varchar not null, "kind" varchar not null, "primaryName" text not null, "names" text[] not null, "nameKeys" text[] not null, "searchText" text not null, "dobYears" jsonb not null, "nationalities" text[] not null, "countries" text[] not null, "programs" text[] not null, "contentHash" varchar not null, "listedAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "sanctioned_party_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_sanctioned_party_search" on "sanctioned_party" using gin ("searchText" gin_trgm_ops);`);
    this.addSql(`alter table "sanctioned_party" add constraint "UQ_sanctioned_party_entry" unique ("source", "entryId");`);

    this.addSql(`create table "sanctioned_address" ("address" varchar(42) not null, "source" varchar not null, "partyId" uuid null, "entryId" varchar not null, "currency" varchar not null, "listedAt" timestamptz(3) not null, constraint "sanctioned_address_address_source_pk" primary key ("address", "source"));`);
    this.addSql(`create index "IDX_sanctioned_address_party" on "sanctioned_address" ("partyId");`);

    this.addSql(`create table "sanctions_list_source" ("source" varchar not null, "version" text not null, "publishedAt" timestamptz(3) not null, "recordCount" integer not null, "partyCount" integer not null, "addressCount" integer not null, "syncedAt" timestamptz(3) not null, "contentDigest" varchar null, "changedAt" timestamptz(3) not null, "rescreenedAt" timestamptz(3) null, "heldVersion" text null, "heldDigest" varchar null, "heldReason" text null, "heldAt" timestamptz(3) null, "approvedVersion" text null, "approvedDigest" varchar null, "approvedByUserId" uuid null, constraint "sanctions_list_source_source_pk" primary key ("source"));`);

    this.addSql(`create table "settings" ("id" smallint not null default 1, "signupMode" varchar not null, "maxCpuPerWorkload" integer not null, "maxMemoryPerWorkload" integer not null, "maxDiskPerWorkload" integer not null, "minimumMachineReleaseVersion" varchar null, "listingMinimumDownlinkMbps" integer not null, "listingMinimumUplinkMbps" integer not null, "listingMinimumDiskRandomReadIops" integer not null, "listingMinimumDiskSequentialMibps" integer not null, "hostPayoutMinimumCents" integer not null, "platformFeeBasisPoints" integer not null, "gpuPlatformFeeBasisPoints" integer not null, "minimumDepositCents" integer not null, "quotaTiers" jsonb not null, "storageMicroUsdPerGibMonth" integer not null, "storageCapGibDefault" integer not null, "abuseEnforcementMode" varchar not null, "maintenanceMode" boolean not null, "drainingMode" varchar not null, "drainingForce" boolean not null, "resourceVersion" integer not null default 1, "updatedBy" uuid null, "updatedAt" timestamptz(3) not null default now(), constraint "settings_id_pk" primary key ("id"));`);

    this.addSql(`create table "settlement_chain_cursor" ("chainId" integer not null, "contractAddress" varchar(42) not null, "lastIndexedBlock" bigint not null, "lastIndexedBlockHash" varchar(66) null, "finalizedBlock" bigint null, "updatedAt" timestamptz(3) not null default now(), constraint "settlement_chain_cursor_chainId_contractAddress_pk" primary key ("chainId", "contractAddress"));`);

    this.addSql(`create table "unmet_demand" ("id" uuid not null default gen_random_uuid(), "deduplicationKey" varchar not null, "organizationId" uuid not null, "priceClass" varchar not null, "continent" "continent_enum" null, "cpu" double precision not null, "memoryGiB" double precision not null, "gpu" integer not null, "wholeMachine" boolean not null, "createdAt" timestamptz(3) not null default now(), constraint "unmet_demand_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_unmet_demand_recent" on "unmet_demand" ("createdAt", "priceClass");`);
    this.addSql(`alter table "unmet_demand" add constraint "UQ_unmet_demand_deduplication" unique ("deduplicationKey");`);

    this.addSql(`create table "user" ("id" uuid not null, "name" varchar not null, "email" varchar not null default '', "emailVerified" boolean not null default false, "twoFactorEnabled" boolean not null default false, "image" text null, "role" "user_role_enum" not null default 'user', "accessStatus" "user_access_status_enum" not null default 'approved', "accessDecidedAt" timestamptz(3) null, "restrictedEvidenceAccess" boolean not null default false, "banned" boolean not null default false, "banReason" text null, "banExpires" timestamptz(3) null, "bannedAt" timestamptz(3) null, "lastActiveOrganizationId" uuid null, "onboardingGoal" "user_onboarding_goal_enum" null, "onboardingStep" "user_onboarding_step_enum" null, "onboardingCompletedAt" timestamptz(3) null, "lastLoginAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "user_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_user_access_created" on "user" ("accessStatus", "createdAt", "id");`);
    this.addSql(`create index "IDX_user_name" on "user" ("name", "id");`);
    this.addSql(`create index "IDX_user_created" on "user" ("createdAt", "id");`);
    this.addSql(`alter table "user" add constraint "user_email_unique" unique ("email");`);

    this.addSql(`create table "twoFactor" ("id" uuid not null default gen_random_uuid(), "secret" text not null, "backupCodes" text not null, "verified" boolean not null default true, "failedVerificationCount" integer not null default 0, "lockedUntil" timestamptz(3) null, "userId" uuid not null, constraint "twoFactor_id_pk" primary key ("id"));`);
    this.addSql(`create index "two_factor_secret_index" on "twoFactor" ("secret");`);
    this.addSql(`create unique index "two_factor_user_id_index" on "twoFactor" ("userId");`);

    this.addSql(`create table "template_bookmark" ("userId" uuid not null, "templateId" varchar not null, "createdAt" timestamptz(3) not null default now(), constraint "template_bookmark_userId_templateId_pk" primary key ("userId", "templateId"));`);

    this.addSql(`create table "settlement_alert" ("id" uuid not null default gen_random_uuid(), "kind" varchar not null, "subject" varchar not null default '', "message" text not null, "raisedAt" timestamptz(3) not null, "lastRaisedAt" timestamptz(3) not null, "occurrences" integer not null default 1, "acknowledgedAt" timestamptz(3) null, "acknowledgedByUserId" uuid null, "acknowledgementNote" text null, "clearedAt" timestamptz(3) null, constraint "settlement_alert_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_settlement_alert_raised" on "settlement_alert" ("raisedAt", "id");`);
    this.addSql(`create index "IDX_settlement_alert_closed" on "settlement_alert" ((coalesce("acknowledgedAt", "clearedAt"))) where "acknowledgedAt" is not null or "clearedAt" is not null;`);
    this.addSql(`create unique index "UQ_settlement_alert_open" on "settlement_alert" ("kind", "subject") where "acknowledgedAt" is null and "clearedAt" is null;`);

    this.addSql(`create table "session" ("id" uuid not null default gen_random_uuid(), "token" varchar not null, "expiresAt" timestamptz(3) not null, "ipAddress" text null, "userAgent" text null, "impersonatedBy" varchar null, "secondFactorVerifiedAt" timestamptz(3) null, "activeOrganizationId" uuid null, "userId" uuid not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "session_id_pk" primary key ("id"));`);
    this.addSql(`create index "session_impersonated_by_index" on "session" ("impersonatedBy");`);
    this.addSql(`create index "session_active_organization_id_index" on "session" ("activeOrganizationId");`);
    this.addSql(`create index "session_user_id_index" on "session" ("userId");`);
    this.addSql(`create index "session_expires_at_index" on "session" ("expiresAt");`);
    this.addSql(`alter table "session" add constraint "session_token_unique" unique ("token");`);

    this.addSql(`create table "passkey" ("id" uuid not null default gen_random_uuid(), "name" text null, "publicKey" text not null, "credentialID" text not null, "counter" integer not null, "deviceType" text not null, "backedUp" boolean not null, "transports" text null, "createdAt" timestamptz(3) not null default now(), "aaguid" text null, "userId" uuid not null, constraint "passkey_id_pk" primary key ("id"));`);
    this.addSql(`create index "passkey_user_id_index" on "passkey" ("userId");`);
    this.addSql(`create unique index "passkey_credential_id_index" on "passkey" ("credentialID");`);

    this.addSql(`create table "organization" ("id" uuid not null, "name" varchar not null, "slug" varchar not null, "logo" text null, "metadata" text null, "personal" boolean not null default false, "createdBy" uuid null, "telemetryEnabled" boolean not null default true, "suspended" boolean not null default false, "suspendedAt" timestamptz(3) null, "suspensionReason" varchar null, "suspendedUntil" timestamptz(3) null, "suspensionCleanupGracePeriodHours" integer not null default 24, "quotaTier" integer not null default 0, "egressTierOverride" varchar null, "egressTierOverrideSetBy" uuid null, "egressTierOverrideSetAt" timestamptz(3) null, "deletedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "organization_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_organization_name" on "organization" ("name", "id");`);
    this.addSql(`create index "IDX_organization_created" on "organization" ("createdAt", "id");`);
    this.addSql(`create unique index "UQ_organization_personal_owner" on "organization" ("createdBy") where "personal" = true and "deletedAt" is null;`);
    this.addSql(`alter table "organization" add constraint "organization_slug_unique" unique ("slug");`);

    this.addSql(`create table "team_wallet" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid null, "chainId" integer not null, "saltNonce" numeric(78,0) not null, "initialOwnerAddress" varchar(42) not null, "safeAddress" varchar(42) not null, "deployedAt" timestamptz(3) null, "recoveryStatus" varchar not null, "recoveryOwnerAddress" varchar(42) null, "recoveryOwnerKind" varchar null, "createdByUserId" uuid null, "custodyCheckFailedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "team_wallet_id_pk" primary key ("id"));`);
    this.addSql(`alter table "team_wallet" add constraint "UQ_team_wallet_safe" unique ("chainId", "safeAddress");`);
    this.addSql(`alter table "team_wallet" add constraint "UQ_team_wallet_organization" unique ("organizationId");`);

    this.addSql(`create table "team_wallet_owner" ("id" uuid not null default gen_random_uuid(), "teamWalletId" uuid not null, "userId" uuid null, "passkeyId" uuid null, "signerAddress" varchar(42) not null, "publicKeyX" varchar(66) not null, "publicKeyY" varchar(66) not null, "verifiers" text not null, "status" varchar not null, "requestedByUserId" uuid null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "team_wallet_owner_id_pk" primary key ("id"));`);
    this.addSql(`alter table "team_wallet_owner" add constraint "UQ_team_wallet_owner_signer" unique ("teamWalletId", "signerAddress");`);

    this.addSql(`create table "tag" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "name" text not null, "color" text null, "createdAt" timestamptz(3) not null default now(), constraint "tag_id_pk" primary key ("id"));`);
    this.addSql(`alter table "tag" add constraint "UQ_tag_organization_name" unique ("organizationId", "name");`);

    this.addSql(`create table "support_access_grant" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "kind" varchar not null, "reason" text not null, "grantedBy" uuid null, "requestedBy" uuid null, "approvedBy" uuid null, "approvedAt" timestamptz(3) null, "revokedBy" uuid null, "revokedAt" timestamptz(3) null, "expiresAt" timestamptz(3) not null, "notifyAfter" timestamptz(3) null, "noticeWithheld" boolean not null default false, "createdAt" timestamptz(3) not null default now(), constraint "support_access_grant_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_support_access_grant_organization_expires" on "support_access_grant" ("organizationId", "expiresAt");`);

    this.addSql(`create table "storage_charge" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceHour" timestamptz(3) not null, "storedBytes" bigint not null, "amountMicroUsd" numeric(40,0) not null, "owedMicroUsd" numeric(40,0) not null default '0', "taxCountry" char(2) null, "taxRateBasisPoints" integer null, "customerType" varchar null, "customerCountry" char(2) null, "createdAt" timestamptz(3) not null default now(), constraint "storage_charge_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_storage_charge_tax_country" on "storage_charge" ("taxCountry", "serviceHour") where "taxCountry" is not null;`);
    this.addSql(`alter table "storage_charge" add constraint "UQ_storage_charge_organization_hour" unique ("organizationId", "serviceHour");`);

    this.addSql(`create table "ssh_known_host" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "host" varchar not null, "port" integer not null, "publicKey" text not null, "createdAt" timestamptz(3) not null default now(), constraint "ssh_known_host_id_pk" primary key ("id"));`);
    this.addSql(`alter table "ssh_known_host" add constraint "UQ_ssh_known_host_organization_address" unique ("organizationId", "host", "port");`);

    this.addSql(`create table "ssh_key" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "name" varchar not null, "description" text null, "type" varchar not null, "publicKey" text not null, "fingerprint" varchar not null, "encryptedPrivateKey" text not null, "lastUsedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "ssh_key_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_ssh_key_organization_created" on "ssh_key" ("organizationId", "createdAt", "id");`);
    this.addSql(`alter table "ssh_key" add constraint "UQ_ssh_key_organization_fingerprint" unique ("organizationId", "fingerprint");`);

    this.addSql(`create table "snapshot" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid null, "general" boolean not null default false, "name" varchar not null, "imageName" varchar not null default '', "ref" varchar null, "digest" varchar null, "state" "snapshot_state_enum" not null default 'pending', "errorReason" varchar null, "size" double precision null, "cpu" integer not null default 2, "gpu" integer not null default 0, "gpu_type" varchar null, "mem" integer not null default 4, "disk" integer not null default 10, "entrypoint" text[] null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), "placementRequestedAt" timestamptz(3) not null default now(), "lastUsedAt" timestamptz(3) null, "buildInfoSnapshotRef" varchar null, "initialMachineId" varchar null, constraint "snapshot_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_snapshot_organization_last_used" on "snapshot" ("organizationId", general, "lastUsedAt" desc nulls last, "createdAt" desc, id desc);`);
    this.addSql(`create index "IDX_snapshot_organization_created" on "snapshot" ("organizationId", "general", "createdAt", "id");`);
    this.addSql(`create index "IDX_snapshot_state_updated" on "snapshot" ("state", "updatedAt", "id");`);
    this.addSql(`create index "snapshot_name_idx" on "snapshot" ("name");`);
    this.addSql(`alter table "snapshot" add constraint "UQ_snapshot_organization_name" unique ("organizationId", "name");`);

    this.addSql(`create table "settlement_event" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contract" varchar not null, "contractAddress" varchar(42) not null, "transactionHash" varchar(66) not null, "logIndex" integer not null, "blockNumber" bigint not null, "blockHash" varchar(66) not null, "blockTimestamp" timestamptz(3) not null, "kind" varchar not null, "args" jsonb not null, "customerAddress" varchar(42) null, "hostAddress" varchar(42) null, "channelId" varchar(66) null, "movements" jsonb not null, "undo" jsonb null, "customerOrganizationId" uuid null, "hostOrganizationId" uuid null, "processedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "settlement_event_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_settlement_event_undo" on "settlement_event" ("chainId", "blockNumber", "logIndex") where "undo" is not null;`);
    this.addSql(`create index "IDX_settlement_event_unprocessed" on "settlement_event" ("chainId", "contractAddress", "blockNumber") where "processedAt" is null;`);
    this.addSql(`create index "IDX_settlement_event_kind" on "settlement_event" ("chainId", "contract", "kind", "blockNumber");`);
    this.addSql(`create index "IDX_settlement_event_channel" on "settlement_event" ("chainId", "contractAddress", "channelId");`);
    this.addSql(`create index "IDX_settlement_event_host_address" on "settlement_event" ("hostAddress");`);
    this.addSql(`create index "IDX_settlement_event_customer_address" on "settlement_event" ("customerAddress");`);
    this.addSql(`create index "IDX_settlement_event_host_organization" on "settlement_event" ("hostOrganizationId", "blockNumber", "logIndex");`);
    this.addSql(`create index "IDX_settlement_event_customer_organization" on "settlement_event" ("customerOrganizationId", "blockNumber", "logIndex");`);
    this.addSql(`alter table "settlement_event" add constraint "UQ_settlement_event_log" unique ("chainId", "transactionHash", "logIndex");`);

    this.addSql(`create table "secret" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "name" varchar(128) not null, "normalizedName" varchar(128) not null, "description" text null, "currentVersion" integer not null default 1, "resourceVersion" integer not null default 1, "createdByPrincipalType" varchar not null, "createdByPrincipalId" varchar not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "secret_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_secret_id_organization" on "secret" ("id", "organizationId");`);
    this.addSql(`create unique index "UQ_secret_organization_normalized_name" on "secret" ("organizationId", "normalizedName");`);

    this.addSql(`create table "secret_version" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "secretId" uuid not null, "version" integer not null, "envelopeFormatVersion" smallint not null, "keyEncryptionKeyId" varchar(128) not null, "encryptedEnvelope" text not null, "createdByPrincipalType" varchar not null, "createdByPrincipalId" varchar not null, "resourceVersion" integer not null default 1, "createdAt" timestamptz(3) not null default now(), "revokedAt" timestamptz(3) null, constraint "secret_version_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_secret_version_identity" on "secret_version" ("id", "organizationId", "secretId");`);
    this.addSql(`create unique index "UQ_secret_version_number" on "secret_version" ("secretId", "version");`);

    this.addSql(`create table "sanctions_subject" ("id" uuid not null default gen_random_uuid(), "kind" varchar not null, "reference" varchar not null, "organizationId" uuid null, "side" varchar not null, "names" text[] not null, "address" varchar(42) null, "countries" text[] not null, "lastScreenedAt" timestamptz(3) null, "clearedMatches" jsonb not null default '[]', "dataVersionAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "sanctions_subject_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_sanctions_subject_screened" on "sanctions_subject" ("lastScreenedAt");`);
    this.addSql(`create index "IDX_sanctions_subject_organization" on "sanctions_subject" ("organizationId");`);
    this.addSql(`create index "IDX_sanctions_subject_address" on "sanctions_subject" ("address");`);
    this.addSql(`create unique index "UQ_sanctions_subject_reference" on "sanctions_subject" ("kind", "reference", "organizationId") nulls not distinct;`);

    this.addSql(`create table "sanctions_case" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid null, "side" varchar not null, "subjectType" varchar not null, "subjectId" varchar not null, "strength" varchar not null, "sources" jsonb not null default '[]', "status" varchar not null, "openedAt" timestamptz(3) not null default now(), "reviewDueAt" timestamptz(3) not null, "decidedAt" timestamptz(3) null, "decidedByUserId" uuid null, "decisionNote" text null, "licenceNumber" varchar null, "servicesStoppedAt" timestamptz(3) null, "depositsDeniedTxHash" varchar(66) null, "blockedPropertyMicroUsd" numeric(40,0) not null, "blockedUnpostedMicroUsd" numeric(40,0) not null, "enforcedState" varchar null, constraint "sanctions_case_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_sanctions_case_open_subject" on "sanctions_case" ("organizationId", "subjectType", "subjectId") nulls not distinct where "status" in ('pending_review', 'confirmed', 'delisting_candidate');`);
    this.addSql(`create index "IDX_sanctions_case_review_due" on "sanctions_case" ("status", "reviewDueAt");`);
    this.addSql(`create index "IDX_sanctions_case_subject" on "sanctions_case" ("subjectType", "subjectId");`);
    this.addSql(`create index "IDX_sanctions_case_open_organization" on "sanctions_case" ("organizationId") where "status" in ('pending_review', 'confirmed', 'delisting_candidate');`);

    this.addSql(`create table "sanctions_appeal" ("id" uuid not null default gen_random_uuid(), "caseId" uuid not null, "submittedByUserId" uuid null, "text" text not null, "submittedAt" timestamptz(3) not null default now(), "decision" varchar null, "decidedByUserId" uuid null, "decidedAt" timestamptz(3) null, constraint "sanctions_appeal_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_sanctions_appeal_case" on "sanctions_appeal" ("caseId");`);

    this.addSql(`create table "registry" ("id" uuid not null default gen_random_uuid(), "registryName" varchar not null, "registryUrl" varchar not null, "username" varchar not null, "encryptedPassword" text null, "passwordVersion" integer not null default 0, "imagePrefix" varchar null, "organizationId" uuid null, "registryType" varchar not null default 'cloud', "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "registry_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_registry_organization_list" on "registry" ("organizationId", "registryType", "createdAt", "id");`);

    this.addSql(`create table "project" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "name" text not null, "description" text null, "encryptedEnv" text null, "placementPolicy" jsonb not null default '{"allowedCountries":[],"verifiedOnly":false}', "createdBy" uuid null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "project_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_project_organization_created" on "project" ("organizationId", "createdAt", "id");`);

    this.addSql(`create table "project_tag" ("id" uuid not null default gen_random_uuid(), "projectId" uuid not null, "tagId" uuid not null, constraint "project_tag_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_project_tag_tag" on "project_tag" ("tagId");`);
    this.addSql(`alter table "project_tag" add constraint "UQ_project_tag" unique ("projectId", "tagId");`);

    this.addSql(`create table "payment_wallet" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "linkedByUserId" uuid null, "address" varchar(42) not null, "verifiedAt" timestamptz(3) not null, "sanctionsStatus" varchar not null, "sanctionsCheckedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "payment_wallet_id_pk" primary key ("id"));`);
    this.addSql(`alter table "payment_wallet" add constraint "UQ_payment_wallet_address" unique ("address");`);
    this.addSql(`alter table "payment_wallet" add constraint "UQ_payment_wallet_organization" unique ("organizationId");`);

    this.addSql(`create table "payment_channel" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "channelId" varchar(66) not null, "customerOrganizationId" uuid not null, "customerAddress" varchar(42) not null, "salt" varchar(66) not null, "chargedMicroUsd" numeric(40,0) not null, "settledChargedMicroUsd" numeric(40,0) not null, "issuedMicroUsd" numeric(40,0) not null, "signedMicroUsd" numeric(40,0) not null, "latestVoucherId" uuid null, "claimedMicroUsd" numeric(40,0) not null, "writtenOffMicroUsd" numeric(40,0) not null, "unsignedWrittenOffMicroUsd" numeric(40,0) not null, "creditedMicroUsd" numeric(40,0) not null, "allocatedMicroUsd" numeric(40,0) not null, "coveredAt" timestamptz(3) not null, "nextIssueAt" timestamptz(3) null, "voucherError" varchar null, "lastClaimedAt" timestamptz(3) null, "claimError" varchar null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "payment_channel_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_payment_channel_issue_due" on "payment_channel" ("nextIssueAt") where "nextIssueAt" is not null;`);
    this.addSql(`create index "IDX_payment_channel_latest_voucher" on "payment_channel" ("latestVoucherId");`);
    this.addSql(`create index "IDX_payment_channel_customer_organization" on "payment_channel" ("customerOrganizationId");`);
    this.addSql(`create index "IDX_payment_channel_customer_address" on "payment_channel" ("chainId", "contractAddress", "customerAddress");`);
    this.addSql(`alter table "payment_channel" add constraint "UQ_payment_channel_customer" unique ("chainId", "contractAddress", "customerOrganizationId");`);
    this.addSql(`alter table "payment_channel" add constraint "UQ_payment_channel_channel" unique ("chainId", "contractAddress", "channelId");`);

    this.addSql(`create table "payment_voucher" ("id" uuid not null default gen_random_uuid(), "paymentChannelId" uuid not null, "sequence" integer not null, "cumulativeMicroUsd" numeric(40,0) not null, "timestamp" timestamptz(3) not null, "metadata" varchar(66) not null, "digest" varchar(66) not null, "signerAddress" varchar(42) null, "signature" text null, "signedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "payment_voucher_id_pk" primary key ("id"));`);
    this.addSql(`alter table "payment_voucher" add constraint "UQ_payment_voucher_sequence" unique ("paymentChannelId", "sequence");`);

    this.addSql(`create table "organization_suspension" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "kind" varchar not null, "reason" varchar null, "suspendedAt" timestamptz(3) not null, "suspendedUntil" timestamptz(3) null, "cleanupGracePeriodHours" integer not null, constraint "organization_suspension_id_pk" primary key ("id"));`);
    this.addSql(`alter table "organization_suspension" add constraint "UQ_organization_suspension_kind" unique ("organizationId", "kind");`);

    this.addSql(`create table "organizationRole" ("id" uuid not null, "organizationId" uuid not null, "role" varchar not null, "permission" text not null, "description" varchar null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) null, constraint "organizationRole_id_pk" primary key ("id"));`);
    this.addSql(`create index "organizationRole_role_index" on "organizationRole" ("role");`);
    this.addSql(`alter table "organizationRole" add constraint "organizationRole_organizationId_role_unique" unique ("organizationId", "role");`);

    this.addSql(`create table "organization_quota_increase_request" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "requestedCpu" integer not null, "requestedMemory" integer not null, "requestedDisk" integer not null, "requestedGpu" integer not null, "useCase" text not null, "status" varchar not null default 'pending', "requestedBy" uuid null, "reviewedBy" uuid null, "reviewedAt" timestamptz(3) null, "decisionReason" text null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "organization_quota_increase_request_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_quota_increase_request_organization" on "organization_quota_increase_request" ("organizationId", "createdAt");`);
    this.addSql(`create index "IDX_quota_increase_request_queue" on "organization_quota_increase_request" ("status", "createdAt");`);
    this.addSql(`create unique index "UQ_quota_increase_request_pending" on "organization_quota_increase_request" ("organizationId") where "status" = 'pending';`);

    this.addSql(`create table "organization_quota" ("organizationId" uuid not null, "total_cpu_quota" integer null, "total_memory_quota" integer not null, "total_disk_quota" integer not null, "total_gpu_quota" integer not null default 0, "allowed_gpu_types" text[] null, "max_cpu_per_workload" integer null, "max_memory_per_workload" integer null, "max_disk_per_workload" integer null, "max_disk_per_non_ephemeral_workload" integer null, "max_cpu_per_gpu_workload" integer null default 16, "max_memory_per_gpu_workload" integer null default 192, "max_disk_per_gpu_workload" integer null default 512, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "organization_quota_organizationId_pk" primary key ("organizationId"));`);

    this.addSql(`create table "organization_limits" ("organizationId" uuid not null, "max_cpu_per_workload" integer null, "max_memory_per_workload" integer null, "max_disk_per_workload" integer null, "storage_cap_gib" integer null, "archiveAfterStoppedDays" integer null, "authenticated_rate_limit" integer null, "sandbox_create_rate_limit" integer null, "sandbox_lifecycle_rate_limit" integer null, "authenticated_rate_limit_ttl_seconds" integer null, "sandbox_create_rate_limit_ttl_seconds" integer null, "sandbox_lifecycle_rate_limit_ttl_seconds" integer null, "sandboxLimitedNetworkEgress" boolean null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "organization_limits_organizationId_pk" primary key ("organizationId"));`);

    this.addSql(`create table "organization_funding" ("organizationId" uuid not null, "runwayWarning" varchar null, "runwayWarnedAt" timestamptz(3) null, "computeStoppedAt" timestamptz(3) null, "resumeMicroUsd" numeric(40,0) null, "storageUnpaidSince" timestamptz(3) null, "updatedAt" timestamptz(3) not null default now(), constraint "organization_funding_organizationId_pk" primary key ("organizationId"));`);

    this.addSql(`create table "organization_egress_month" ("organizationId" uuid not null, "monthStartedAt" timestamptz(3) not null, "egressBytes" numeric(40,0) not null, constraint "organization_egress_month_organizationId_monthStartedAt_pk" primary key ("organizationId", "monthStartedAt"));`);

    this.addSql(`create table "notification_channel" ("id" uuid not null default gen_random_uuid(), "enabled" boolean not null default true, "disabledReason" varchar null, "disabledAt" timestamptz(3) null, "failingSince" timestamptz(3) null, "lastError" text null, "lastSucceededAt" timestamptz(3) null, "organizationId" uuid not null, "name" text not null, "type" varchar not null, "encryptedConfig" text not null, "appDeploy" boolean not null default false, "appBuildError" boolean not null default false, "databaseBackup" boolean not null default false, "volumeBackup" boolean not null default false, "serverThreshold" boolean not null default false, "serviceCrashed" boolean not null default false, "serviceUnhealthy" boolean not null default false, "machineOffline" boolean not null default false, "scheduleFailed" boolean not null default false, "backupMissing" boolean not null default false, "billingLowBalance" boolean not null default false, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "notification_channel_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_notification_channel_organization_created" on "notification_channel" ("organizationId", "createdAt");`);

    this.addSql(`create table "machine" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "identityPublicKey" text null, "identityKeyId" varchar null, "identityKeyRegisteredAt" timestamptz(3) null, "sshHostPublicKey" text null, "readinessReason" varchar(1024) null, "cpu" double precision not null default 0, "allocatableMemoryMiB" integer not null default 0, "vmMemoryOverheadMiB" integer not null default 0, "vcpuGranularity" integer not null default 1, "sharesCoresAcrossTeams" boolean not null default false, "diskGiB" double precision not null default 0, "gpuCards" jsonb not null default '[]', "stoppedGpuCards" jsonb not null default '[]', "hostPresent" boolean not null default false, "usableGpuCount" integer not null default 0, "onDemandGpuCount" integer not null default 0, "unusableGpuHolders" text[] not null default '{}', "offDemandGpuHolders" text[] not null default '{}', "gpuOffered" boolean not null default false, "currentCpuUsagePercentage" double precision not null default 0, "currentMemoryUsagePercentage" double precision not null default 0, "currentDiskUsagePercentage" double precision not null default 0, "currentAllocatedCpu" double precision not null default 0, "currentAllocatedMemoryMiB" integer not null default 0, "currentAllocatedDiskGiB" double precision not null default 0, "currentSupportCpu" double precision not null default 0, "currentSupportMemoryMiB" integer not null default 0, "currentSupportDiskGiB" double precision not null default 0, "currentSnapshotCount" integer not null default 0, "currentStartedWorkloads" integer not null default 0, "country" varchar(2) null, "continent" "continent_enum" null, "region" varchar null, "city" varchar null, "latitude" double precision null, "longitude" double precision null, "name" varchar not null, "state" "machine_state_enum" not null default 'initializing', "appVersion" varchar null default 'v0.0.0-dev', "lastChecked" timestamptz(3) null, "lastHealthyAt" timestamptz(3) null, "unschedulable" boolean not null default false, "staffPause" jsonb null, "draining" boolean not null default false, "withdrawnAt" timestamptz(3) null, "updateSlotGrantedAt" timestamptz(3) null, "serviceHealth" jsonb null, "runtimeCapabilities" jsonb null, "updateStatus" jsonb null, "diagnostics" jsonb null, "paymentHolds" jsonb null, "localBenchmark" jsonb null, "maintenanceWindowStartMinute" integer null, "maintenanceWindowDurationMinutes" integer null, "offeredVcpus" integer null, "offeredMemoryGib" integer null, "offeredDiskGib" integer null, "rentGpu" boolean not null default false, "rentGpuOnlyWhenIdle" boolean not null default true, "maxUnpostedMicroUsd" numeric(40,0) null, "enrollmentKeyId" uuid null, "sessionGeneration" integer not null default 0, "tunnelPlanVersion" bigint not null default 0, "tunnelPlanGeneratedAt" timestamptz(3) not null default CURRENT_TIMESTAMP, "desiredStateRevision" bigint not null default 0, "appliedDesiredStateRevision" bigint not null default 0, "desiredStateGeneratedAt" timestamptz(3) not null default CURRENT_TIMESTAMP, "sessionExpiresAt" timestamptz(3) null, "tier" varchar not null default 'private', "tierReasons" text[] not null default '{}', "adminTierCap" varchar null, "adminTierCapReason" varchar null, "datacenterApprovedAt" timestamptz(3) null, "category" varchar null, "cpuModel" varchar null, "measuredVcpu" integer null, "measuredMemoryGib" integer null, "measuredDiskGib" integer null, "cpuSingleThreadScore" integer null, "cpuScorePerVcpu" integer null, "memoryBandwidthMibps" integer null, "memoryLatencyNs" integer null, "diskRandomReadIops" integer null, "diskSequentialMibps" integer null, "diskSequentialWriteMibps" integer null, "diskReadLatencyMicros" integer null, "diskFsyncLatencyMicros" integer null, "networkDownlinkMbps" integer null, "networkUplinkMbps" integer null, "networkMinRttMs" double precision null, "networkLoadedRttMs" double precision null, "networkJitterMs" double precision null, "gpuType" varchar null, "gpuCount" integer not null default 0, "gpuMemoryGib" integer not null default 0, "gpuTflops" integer not null default 0, "gpuUsableMemoryMib" integer not null default 0, "gpuCopyMibps" integer not null default 0, "measuredAt" timestamptz(3) null, "latestBenchmarkId" uuid null, "inventoryDigest" varchar(64) null, "benchmarkedInventoryDigest" varchar(64) null, "fingerprintConflict" boolean not null default false, "fingerprintClearedMachineIds" uuid[] not null default '{}', "listedSince" timestamptz(3) null, "restrictedAt" timestamptz(3) null, "restrictionReason" varchar null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "machine_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_enrollment_key" on "machine" ("organizationId", "enrollmentKeyId") where "enrollmentKeyId" IS NOT NULL;`);
    this.addSql(`create index "IDX_machine_tier_category" on "machine" ("tier", "category");`);
    this.addSql(`create index "IDX_machine_ready_worker" on "machine" ("id") where "state" = 'ready';`);
    this.addSql(`create index "IDX_machine_unschedulable_worker" on "machine" ("id") where "unschedulable" = true;`);
    this.addSql(`create index "IDX_machine_withdrawn_worker" on "machine" ("id") where "withdrawnAt" is not null and "state" <> 'decommissioned';`);
    this.addSql(`create index "IDX_machine_draining_worker" on "machine" ("id") where "draining" = true and "state" <> 'decommissioned';`);
    this.addSql(`create index "IDX_machine_control_refresh" on "machine" ("tunnelPlanGeneratedAt", "id") where "sessionExpiresAt" is not null;`);
    this.addSql(`create index "IDX_machine_scheduling_session" on "machine" ("state", "unschedulable", "draining", "sessionExpiresAt");`);
    this.addSql(`create index "IDX_machine_organization_list" on "machine" ("organizationId", "createdAt", "id");`);
    this.addSql(`create index "IDX_machine_location" on "machine" ("continent", "country");`);
    this.addSql(`create unique index "IDX_machine_identity_key" on "machine" ("identityKeyId") where "identityKeyId" IS NOT NULL;`);
    this.addSql(`alter table "machine" add constraint "UQ_machine_organization_name" unique ("organizationId", "name");`);

    this.addSql(`create table "supplier_account" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "hostAddress" varchar(42) not null, "hostOrganizationId" uuid null, "machineId" uuid null, "lockedMicroUsd" numeric(40,0) not null, "availableMicroUsd" numeric(40,0) not null, "nextUnlockAt" timestamptz(3) null, "postedTotalMicroUsd" numeric(40,0) not null, "withdrawnTotalMicroUsd" numeric(40,0) not null, "payoutAddress" varchar(42) null, "pendingPayoutAddress" varchar(42) null, "pendingEffectiveAt" timestamptz(3) null, "syncedBlock" bigint not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "supplier_account_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_supplier_account_unlock" on "supplier_account" ("nextUnlockAt", "id") where "lockedMicroUsd" > 0;`);
    this.addSql(`create index "IDX_supplier_account_machine" on "supplier_account" ("machineId");`);
    this.addSql(`create index "IDX_supplier_account_host_organization" on "supplier_account" ("hostOrganizationId");`);
    this.addSql(`alter table "supplier_account" add constraint "UQ_supplier_account_host" unique ("chainId", "contractAddress", "hostAddress");`);

    this.addSql(`create table "snapshot_machine" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "snapshotRef" varchar not null, "state" "snapshot_machine_state_enum" not null, "digest" varchar null, "sizeBytes" bigint not null default '0', "errorReason" varchar null, "preparedTemplate" jsonb null, "observedAt" timestamptz(3) not null, constraint "snapshot_machine_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_snapshot_machine_snapshot_state" on "snapshot_machine" ("snapshotRef", "state");`);
    this.addSql(`alter table "snapshot_machine" add constraint "snapshot_machine_machineid_snapshotref_unique" unique ("machineId", "snapshotRef");`);

    this.addSql(`create table "machine_threshold" ("machineId" uuid not null, "metric" varchar not null, "limitPercent" integer null, "exceededSince" timestamptz(3) null, "notifiedAt" timestamptz(3) null, constraint "machine_threshold_machineId_metric_pk" primary key ("machineId", "metric"));`);

    this.addSql(`create table "machine_snapshot_target" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "snapshotRef" varchar not null, "reason" "machine_snapshot_target_reason_enum" not null, "template" jsonb null, "registryId" varchar null, "requestId" uuid null, "createdAt" timestamptz(3) not null default now(), constraint "machine_snapshot_target_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_snapshot_target_snapshot" on "machine_snapshot_target" ("snapshotRef", "reason", "createdAt");`);
    this.addSql(`create unique index "machine_snapshot_target_unique" on "machine_snapshot_target" ("machineId", "snapshotRef", "reason") where "requestId" is null;`);

    this.addSql(`create table "machine_session" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "generation" integer not null, "tokenHash" varchar(64) not null, "expiresAt" timestamptz(3) not null, "revokedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "machine_session_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "IDX_machine_session_token_hash" on "machine_session" ("tokenHash");`);
    this.addSql(`create index "IDX_machine_session_expiry" on "machine_session" ("expiresAt");`);
    this.addSql(`create unique index "IDX_machine_session_machine_generation" on "machine_session" ("machineId", "generation");`);

    this.addSql(`create table "machine_revocation" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "reason" varchar not null default 'legal', "state" varchar not null default 'evacuating', "startedAt" timestamptz(3) not null, "priorDraining" boolean not null, "priorWithdrawnAt" timestamptz(3) null, "remainingWorkloads" integer not null default 0, "remainingVolumes" integer not null default 0, "remainingBytes" bigint not null default '0', "progressAt" timestamptz(3) not null, "escalatedAt" timestamptz(3) null, "eraseOrderedAt" timestamptz(3) null, "eraseCaseId" uuid null, "erasedAt" timestamptz(3) null, "cancelledAt" timestamptz(3) null, "restoredAt" timestamptz(3) null, "restoreAttempts" integer not null default 0, constraint "machine_revocation_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_revocation_restore" on "machine_revocation" ("id") where "state" = 'cancelled' and "restoredAt" is null;`);
    this.addSql(`create index "IDX_machine_revocation_machine" on "machine_revocation" ("machineId", "startedAt");`);
    this.addSql(`create unique index "UQ_machine_revocation_open" on "machine_revocation" ("machineId") where "state" in ('evacuating', 'evacuated', 'erase_ordered');`);

    this.addSql(`create table "machine_public_address" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "address" varchar not null, "firstSeenAt" timestamptz(3) not null, "lastSeenAt" timestamptz(3) not null, constraint "machine_public_address_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_public_address_address" on "machine_public_address" ("address", "lastSeenAt");`);
    this.addSql(`create index "IDX_machine_public_address_machine" on "machine_public_address" ("machineId", "lastSeenAt");`);

    this.addSql(`create table "machine_observation" ("machineId" uuid not null, "sessionId" uuid not null, "generation" integer not null, "cpu" double precision not null, "allocatableMemoryMiB" integer not null, "diskGiB" double precision not null, "observedAt" timestamptz(3) not null, "uptimeOnlineSeconds" double precision not null default 0, "uptimeObservedSeconds" double precision not null default 0, "updatedAt" timestamptz(3) not null default now(), constraint "machine_observation_machineId_pk" primary key ("machineId"));`);

    this.addSql(`create table "machine_host_key" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "address" varchar(42) not null, "registeredAt" timestamptz(3) not null, "retiredAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "machine_host_key_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_host_key_machine" on "machine_host_key" ("machineId");`);
    this.addSql(`create unique index "UQ_machine_host_key_current" on "machine_host_key" ("machineId") where "retiredAt" IS NULL;`);
    this.addSql(`alter table "machine_host_key" add constraint "UQ_machine_host_key_address" unique ("address");`);

    this.addSql(`create table "machine_health_gap" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "startAt" timestamptz(3) not null, "endAt" timestamptz(3) not null, constraint "machine_health_gap_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_health_gap_machine" on "machine_health_gap" ("machineId", "endAt");`);

    this.addSql(`create table "machine_fingerprint_component" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "kind" varchar not null, "valueDigest" varchar(64) not null, "createdAt" timestamptz(3) not null default now(), constraint "machine_fingerprint_component_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_fingerprint_component_value" on "machine_fingerprint_component" ("kind", "valueDigest");`);
    this.addSql(`alter table "machine_fingerprint_component" add constraint "UQ_machine_fingerprint_component" unique ("machineId", "kind", "valueDigest");`);

    this.addSql(`create table "machine_edge_binding" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "edgeId" uuid not null, "machineSessionGeneration" integer not null, "desiredState" varchar not null default 'active', "observedState" varchar not null default 'pending', "revision" integer not null default 1, "digest" char(64) not null, "targetRevision" integer not null default 1, "targetDigest" char(64) not null, "leaseExpiresAt" timestamptz(3) not null, "lastAcknowledgedAt" timestamptz(3) null, "activeConnectionId" uuid null, "replacementConnectionId" uuid null, "observedRttMilliseconds" double precision null, "observedLossRatio" double precision null, "observedCarrier" varchar null, "lastError" varchar(1000) null, "drainingAt" timestamptz(3) null, "releasedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "machine_edge_binding_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_machine_edge_binding_backend_fence" on "machine_edge_binding" ("id", "machineId", "edgeId", "machineSessionGeneration", "revision", "digest");`);
    this.addSql(`create index "IDX_machine_edge_binding_machine_state" on "machine_edge_binding" ("machineId", "observedState");`);
    this.addSql(`create index "IDX_machine_edge_binding_edge_expiry" on "machine_edge_binding" ("edgeId", "leaseExpiresAt");`);
    this.addSql(`create unique index "UQ_machine_edge_binding_live" on "machine_edge_binding" ("machineId", "edgeId") where "observedState" in ('pending', 'active', 'replacing', 'draining');`);

    this.addSql(`create table "machine_connection_coverage" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "bucketStart" timestamptz(3) not null, "covered" tstzmultirange not null default '{}', "overflowWorkloadIds" text[] not null default '{}', constraint "machine_connection_coverage_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_connection_coverage_bucket" on "machine_connection_coverage" ("bucketStart");`);
    this.addSql(`alter table "machine_connection_coverage" add constraint "UQ_machine_connection_coverage_bucket" unique ("machineId", "bucketStart");`);

    this.addSql(`create table "machine_benchmark" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "jobId" uuid null, "trigger" varchar not null, "state" varchar not null default 'pending', "nonce" varchar(64) not null, "cpu" integer not null, "memoryGib" integer not null, "diskGib" integer not null, "gpu" integer not null, "issuedAt" timestamptz(3) not null, "challengeExpiresAt" timestamptz(3) not null, "completedAt" timestamptz(3) null, "measurements" jsonb null, "failureReasons" text[] not null default '{}', "evidenceDigest" varchar(64) null, "inventoryDigest" varchar(64) null, "release" varchar null, "attempt" integer not null default 1, "deferralReason" varchar null, "nextAttemptAt" timestamptz(3) null, "validUntil" timestamptz(3) null, constraint "machine_benchmark_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_benchmark_machine" on "machine_benchmark" ("machineId", "issuedAt");`);
    this.addSql(`create unique index "UQ_machine_benchmark_pending" on "machine_benchmark" ("machineId") where "state" = 'pending';`);

    this.addSql(`create table "machine_assessment" ("machineId" uuid not null, "qualified" boolean not null default false, "reliabilityBasisPoints" integer not null default 0, "successfulSamples" integer not null default 0, "machineAttributableFailures" integer not null default 0, "unattributedFailureCount" integer not null default 0, "neutralEventCount" integer not null default 0, "successMass" double precision not null default 0, "failureMass" double precision not null default 0, "placementWindow" integer not null default 1, "attestationBasisPoints" integer not null default 10000, "reconciledWindowCount" integer not null default 0, "quarantinedLineCount" integer not null default 0, "uptimeBasisPoints" integer not null default 10000, "platformObservedEventCount" integer not null default 0, "platformCausedEventCount" integer not null default 0, "healthBasisPoints" integer not null default 10000, "restrictionReason" varchar(64) null, "restrictedUntil" timestamptz(3) null, "probationEndsAt" timestamptz(3) null, "evidenceSince" timestamptz(3) null, "releasedAt" timestamptz(3) null, "relapseCount" integer not null default 0, "qualificationExpiresAt" timestamptz(3) null, "observationWindowStartedAt" timestamptz(3) null, "observationWindowEndedAt" timestamptz(3) null, "trustStage" varchar not null default 'probationary', "qualificationReasons" jsonb not null default '[]', "assessedAt" timestamptz(3) not null, "updatedAt" timestamptz(3) not null default now(), constraint "machine_assessment_machineId_pk" primary key ("machineId"));`);

    this.addSql(`create table "job" ("id" uuid not null default gen_random_uuid(), "version" integer not null default 1, "type" varchar not null, "status" "job_status_enum" not null default 'pending', "machineId" uuid not null, "resourceType" "job_resourcetype_enum" not null, "resourceId" varchar not null, "assignmentGeneration" integer null, "payload" jsonb null, "registrySources" jsonb null, "resultMetadata" jsonb null, "executionResult" jsonb null, "availableAt" timestamptz(3) not null default CURRENT_TIMESTAMP, "attempt" integer not null default 0, "maxAttempts" integer not null default 3, "leaseToken" uuid null, "leaseExpiresAt" timestamptz(3) null, "leasedBySessionId" uuid null, "heldUntil" timestamptz(3) null, "acceptedAttempt" integer null, "acceptedLeaseToken" uuid null, "acceptedSessionId" uuid null, "resultDigest" varchar(64) null, "projectionStatus" "job_projection_status_enum" not null default 'not_required', "projectedAt" timestamptz(3) null, "projectionClaimedAt" timestamptz(3) null, "projectionRetryAt" timestamptz(3) null, "projectionAttempts" integer not null default 0, "projectionError" text null, "traceContext" jsonb null, "errorMessage" text null, "startedAt" timestamptz(3) null, "completedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "job_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "IDX_UNIQUE_INCOMPLETE_CONTAINER_RESTART" on "job" ("resourceId", ("payload"->'restartContainer'->>'container')) where "completedAt" is null and "type" = 'restart_container';`);
    this.addSql(`create index "IDX_job_held_resource" on "job" ("machineId", "resourceType", "resourceId") where "heldUntil" is not null;`);
    this.addSql(`create index "job_resourceType_resourceId_index" on "job" ("resourceType", "resourceId");`);
    this.addSql(`create index "job_status_createdAt_index" on "job" ("status", "createdAt");`);
    this.addSql(`create index "IDX_job_projection_status_completed" on "job" ("projectionStatus", "completedAt");`);
    this.addSql(`create index "IDX_job_status_lease_expiry" on "job" ("status", "leaseExpiresAt");`);
    this.addSql(`create index "IDX_job_machine_status_created" on "job" ("machineId", "status", "createdAt", "id");`);
    this.addSql(`create unique index "IDX_UNIQUE_INCOMPLETE_BACKUP_JOB" on "job" ("resourceType", "resourceId", "machineId") where "completedAt" is null and "type" in ('create_workload_backup', 'backup_volumes');`);
    this.addSql(`create unique index "IDX_UNIQUE_INCOMPLETE_JOB" on "job" ("resourceType", "resourceId", "machineId") where "completedAt" is null and "type" not in ('create_workload_backup', 'backup_volumes', 'run_command', 'exec_to_object', 'exec_from_object', 'archive_to_object', 'extract_from_object', 'restart_container');`);

    this.addSql(`create table "machine_qualification_challenge" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "machineSessionId" uuid not null, "machineSessionGeneration" integer not null, "machineKeyId" varchar not null, "jobId" uuid null, "qualificationClass" varchar not null, "requestedCheckIds" jsonb not null, "workLimits" jsonb not null, "canarySnapshot" text not null, "canaryCreditMicroUsd" numeric(40,0) not null default '0', "nonceDigest" varchar(64) not null, "requestDigest" varchar(64) not null, "inputFingerprint" varchar(71) not null, "releaseDigest" varchar(71) not null, "hypervisorVersion" varchar(64) null, "state" varchar(32) not null, "reasonCode" varchar null, "issuedAt" timestamptz(3) not null, "expiresAt" timestamptz(3) not null, "consumedAt" timestamptz(3) null, "completedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "machine_qualification_challenge_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_machine_qualification_challenge_job" on "machine_qualification_challenge" ("jobId") where "jobId" is not null;`);
    this.addSql(`create index "IDX_machine_qualification_challenge_machine_issued" on "machine_qualification_challenge" ("machineId", "issuedAt");`);
    this.addSql(`create index "IDX_machine_qualification_challenge_machine_state" on "machine_qualification_challenge" ("machineId", "state", "completedAt");`);

    this.addSql(`create table "machine_qualification_evidence" ("id" uuid not null default gen_random_uuid(), "challengeId" uuid not null, "canonicalPayload" jsonb not null, "payloadDigest" varchar(64) not null, "signature" varchar not null, "signingKeyId" varchar not null, "releaseDigest" varchar not null, "environmentFingerprint" varchar(71) not null, "checkResults" jsonb not null, "metrics" jsonb not null, "verdict" varchar(32) not null, "reasonCodes" jsonb not null, "receivedAt" timestamptz(3) not null, "appraisedAt" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), constraint "machine_qualification_evidence_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_machine_qualification_evidence_digest" on "machine_qualification_evidence" ("payloadDigest");`);
    this.addSql(`create unique index "UQ_machine_qualification_evidence_challenge" on "machine_qualification_evidence" ("challengeId");`);

    this.addSql(`create table "log_volume" ("organizationId" uuid not null, "day" date not null, "sourceKind" varchar not null, "machineId" uuid not null, "bytes" bigint not null, constraint "log_volume_organizationId_day_sourceKind_machineId_pk" primary key ("organizationId", "day", "sourceKind", "machineId"));`);

    this.addSql(`create table "host_tax_profile" ("organizationId" uuid not null, "status" varchar not null, "requestedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "host_tax_profile_organizationId_pk" primary key ("organizationId"));`);

    this.addSql(`create table "host_tax_form" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "formKind" varchar not null, "usPerson" boolean not null, "legalName" varchar(200) not null, "businessName" varchar(200) null, "federalTaxClassification" varchar(100) null, "entityCountry" char(2) null, "citizenshipCountry" char(2) null, "addressLine1" varchar(200) not null, "addressLine2" varchar(200) null, "city" varchar(100) not null, "region" varchar(100) null, "postalCode" varchar(32) null, "country" char(2) not null, "tinType" varchar not null, "tinCiphertext" text null, "tinFingerprint" text null, "tinLast4" varchar(4) null, "foreignTinNotRequired" boolean not null default false, "dateOfBirth" date null, "signerName" varchar(200) not null, "signerCapacity" varchar(100) null, "signedAt" timestamptz(3) not null, "signatureIp" text null, "perjuryCertificationVersion" varchar not null, "electronicDeliveryConsentAt" timestamptz(3) null, "formRevision" varchar not null, "expiresAt" timestamptz(3) null, "invalidatedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "host_tax_form_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_host_tax_form_tin_fingerprint" on "host_tax_form" ("tinFingerprint");`);
    this.addSql(`create index "IDX_host_tax_form_organization_signed" on "host_tax_form" ("organizationId", "signedAt");`);

    this.addSql(`create table "host_tax_year" ("organizationId" uuid not null, "year" integer not null, "postedMicroUsd" numeric(40,0) not null default 0, "reducedMicroUsd" numeric(40,0) not null default 0, "withdrawnMicroUsd" numeric(40,0) not null default 0, "withdrawalCount" integer not null default 0, "carriedPostedMicroUsd" numeric(40,0) not null default 0, "carriedWithdrawnMicroUsd" numeric(40,0) not null default 0, "carriedWithdrawalCount" integer not null default 0, "formRequestedAt" timestamptz(3) null, "postingHeldAt" timestamptz(3) null, "usPerson" boolean null, "recipient" jsonb null, "recipientTinCiphertext" text null, "recipientTinFingerprint" text null, "recipientFormId" uuid null, "reportable" boolean not null default false, "informationReturn" varchar not null default 'none', "filingStatus" varchar not null default 'none', "filingReference" varchar(100) null, "filedAt" timestamptz(3) null, "closedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "host_tax_year_organizationId_year_pk" primary key ("organizationId", "year"));`);
    this.addSql(`create index "IDX_host_tax_year_taxpayer" on "host_tax_year" ("year", "recipientTinFingerprint");`);
    this.addSql(`create index "IDX_host_tax_year_year" on "host_tax_year" ("year", "reportable");`);

    this.addSql(`create table "host_tax_filing" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "year" integer not null, "correctsFilingId" uuid null, "kind" varchar not null, "informationReturn" varchar not null, "postedMicroUsd" numeric(40,0) not null, "reducedMicroUsd" numeric(40,0) not null, "recipient" jsonb null, "recipientTinCiphertext" text null, "recipientTinFingerprint" text null, "filingReference" varchar(100) not null, "filedAt" timestamptz(3) not null, "recordedByUserId" uuid not null, "note" text null, "recordedAt" timestamptz(3) not null default now(), constraint "host_tax_filing_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_host_tax_filing_organization_year" on "host_tax_filing" ("organizationId", "year");`);
    this.addSql(`alter table "host_tax_filing" add constraint "UQ_host_tax_filing_corrects" unique ("correctsFilingId");`);
    this.addSql(`create unique index "UQ_host_tax_filing_original" on "host_tax_filing" ("organizationId", "year") where "correctsFilingId" IS NULL;`);

    this.addSql(`create table "host_profile" ("organizationId" uuid not null, "displayName" varchar(64) null, "description" varchar(280) null, "verificationStatus" varchar not null default 'none', "verificationKind" varchar null, "verificationRequestedAt" timestamptz(3) null, "verifiedAt" timestamptz(3) null, "verifiedBy" uuid null, "verificationExpiresAt" timestamptz(3) null, "verificationNote" varchar(500) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "host_profile_organizationId_pk" primary key ("organizationId"));`);
    this.addSql(`create index "IDX_host_profile_verification_queue" on "host_profile" ("verificationStatus", "verificationRequestedAt");`);

    this.addSql(`create table "destination" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "name" varchar not null, "endpoint" text not null, "region" varchar not null, "bucket" varchar not null, "encryptedCredentials" text not null, "encryptionEnabled" boolean not null default false, "encryptionRecipient" text null, "encryptedEncryptionKey" text null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "destination_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_destination_organization_created" on "destination" ("organizationId", "createdAt", "id");`);

    this.addSql(`create table "backup_purge" ("id" uuid not null default gen_random_uuid(), "destinationId" uuid not null, "folder" text not null, "appName" varchar not null, "attempts" integer not null default 0, "nextAttemptAt" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), constraint "backup_purge_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_backup_purge_next_attempt" on "backup_purge" ("nextAttemptAt");`);

    this.addSql(`create table "delivery_message" ("id" uuid not null default gen_random_uuid(), "kind" varchar not null, "organizationId" uuid not null, "type" varchar not null, "payload" jsonb not null, "deduplicationKey" text not null, "createdAt" timestamptz(3) not null default now(), constraint "delivery_message_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_delivery_message_created" on "delivery_message" ("createdAt");`);
    this.addSql(`alter table "delivery_message" add constraint "UQ_delivery_message_deduplication_key" unique ("kind", "organizationId", "deduplicationKey");`);

    this.addSql(`create table "delegated_signer" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "organizationId" uuid not null, "customerAddress" varchar(42) not null, "signerAddress" varchar(42) not null, "encryptedPrivateKey" text not null, "retiredAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "delegated_signer_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_delegated_signer_active_customer" on "delegated_signer" ("chainId", "contractAddress", "customerAddress") where "retiredAt" is null;`);
    this.addSql(`alter table "delegated_signer" add constraint "UQ_delegated_signer_signer" unique ("chainId", "contractAddress", "signerAddress");`);

    this.addSql(`create table "signature_audit" ("id" uuid not null default gen_random_uuid(), "delegatedSignerId" uuid not null, "kind" varchar not null, "digest" varchar(66) not null, "voucherId" uuid null, "evidence" jsonb not null, "signedAt" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), constraint "signature_audit_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_signature_audit_voucher" on "signature_audit" ("voucherId");`);
    this.addSql(`create index "IDX_signature_audit_signer" on "signature_audit" ("delegatedSignerId", "signedAt");`);

    this.addSql(`create table "database_certificate_authority" ("organizationId" uuid not null, "certificate" text not null, "encryptedPrivateKey" text not null, "expiresAt" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "database_certificate_authority_organizationId_pk" primary key ("organizationId"));`);

    this.addSql(`create table "billing_tax_evidence" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "customerType" varchar not null, "country" char(2) not null, "declaredCountry" char(2) not null, "ipCountryAtDeclaration" char(2) null, "ipRegionAtDeclaration" varchar(100) null, "declaredAt" timestamptz(3) not null, "taxIdCiphertext" text null, "vatIdValidatedAt" timestamptz(3) null, "vatIdConfirmedAt" timestamptz(3) null, "vatIdValidationName" varchar(200) null, "vatIdRejectedAt" timestamptz(3) null, "recordedAt" timestamptz(6) not null, constraint "billing_tax_evidence_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_billing_tax_evidence_organization_recorded" on "billing_tax_evidence" ("organizationId", "recordedAt" desc);`);

    this.addSql(`create table "billing_receipt" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "month" char(7) not null, "sequence" integer not null, "issuedAt" timestamptz(3) not null, "billTo" jsonb not null, "content" jsonb not null, "createdAt" timestamptz(3) not null default now(), constraint "billing_receipt_id_pk" primary key ("id"));`);
    this.addSql(`alter table "billing_receipt" add constraint "UQ_billing_receipt_sequence" unique ("sequence");`);
    this.addSql(`alter table "billing_receipt" add constraint "UQ_billing_receipt_organization_month" unique ("organizationId", "month");`);

    this.addSql(`create table "billing_profile" ("organizationId" uuid not null, "customerType" varchar not null, "legalName" varchar(200) null, "addressLine1" varchar(200) null, "addressLine2" varchar(200) null, "city" varchar(100) null, "region" varchar(100) null, "postalCode" varchar(32) null, "country" char(2) not null, "taxIdCiphertext" text null, "vatIdValidatedAt" timestamptz(3) null, "vatIdValidationName" varchar(200) null, "vatIdConfirmedAt" timestamptz(3) null, "vatIdCheckedAt" timestamptz(3) null, "vatIdRejectedAt" timestamptz(3) null, "declaredCountry" char(2) not null, "ipCountryAtDeclaration" char(2) null, "ipRegionAtDeclaration" varchar(100) null, "declaredAt" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "billing_profile_organizationId_pk" primary key ("organizationId"));`);

    this.addSql(`create table "billing_budget_version" ("organizationId" uuid not null, "resourceVersion" integer not null, "monthlyLimitMicroUsd" numeric(40,0) not null, "mode" varchar not null, "warningThresholdBasisPoints" integer not null, "updatedBy" varchar not null, "updatedAt" timestamptz(3) not null, constraint "billing_budget_version_organizationId_resourceVersion_pk" primary key ("organizationId", "resourceVersion"));`);
    this.addSql(`create index "IDX_billing_budget_version_history" on "billing_budget_version" ("organizationId", "updatedAt");`);

    this.addSql(`create table "billing_budget" ("organizationId" uuid not null, "resourceVersion" integer not null default 1, "monthlyLimitMicroUsd" numeric(40,0) not null, "mode" varchar not null default 'alert', "warningThresholdBasisPoints" integer not null default 8000, "updatedBy" varchar not null, "updatedAt" timestamptz(3) not null default now(), constraint "billing_budget_organizationId_pk" primary key ("organizationId"));`);

    this.addSql(`create table "auto_sweep" ("organizationId" uuid not null, "lastAttemptAt" timestamptz(3) null, "lastTransactionHash" varchar(66) null, "failure" varchar null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "auto_sweep_organizationId_pk" primary key ("organizationId"));`);

    this.addSql(`create table "apikey" ("id" uuid not null default gen_random_uuid(), "configId" text not null default 'default', "name" text null, "start" text null, "referenceId" uuid not null, "prefix" text null, "key" text not null, "refillInterval" integer null, "refillAmount" integer null, "lastRefillAt" timestamptz(3) null, "enabled" boolean null default true, "rateLimitEnabled" boolean null default true, "rateLimitTimeWindow" integer null, "rateLimitMax" integer null, "requestCount" integer null default 0, "remaining" integer null, "lastRequest" timestamptz(3) null, "expiresAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), "permissions" text null, "metadata" text null, "projectIds" uuid[] null, constraint "apikey_id_pk" primary key ("id"));`);
    this.addSql(`create index "apikey_config_id_index" on "apikey" ("configId");`);
    this.addSql(`create index "apikey_reference_id_index" on "apikey" ("referenceId");`);
    this.addSql(`alter table "apikey" add constraint "apikey_key_unique" unique ("key");`);

    this.addSql(`create table "api_key_budget" ("apiKeyId" uuid not null, "organizationId" uuid not null, "computeSpendLimitMicroUsd" numeric(40,0) null, "maxConcurrentSandboxes" integer null, "updatedAt" timestamptz(3) not null default now(), constraint "api_key_budget_apiKeyId_pk" primary key ("apiKeyId"));`);
    this.addSql(`create index "IDX_api_key_budget_organization" on "api_key_budget" ("organizationId");`);

    this.addSql(`create table "ofac_report" ("id" uuid not null default gen_random_uuid(), "caseId" uuid null, "kind" varchar not null, "dueAt" timestamptz(3) not null, "filedAt" timestamptz(3) null, "filedByUserId" uuid null, "orsReference" varchar null, "closedAt" timestamptz(3) null, "closedByUserId" uuid null, "closedNote" text null, "payload" jsonb not null, "recordsUntil" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "ofac_report_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_ofac_report_case" on "ofac_report" ("caseId");`);
    this.addSql(`create index "IDX_ofac_report_due" on "ofac_report" ("dueAt") where "filedAt" is null and "closedAt" is null;`);

    this.addSql(`create table "sanctions_rejection" ("id" uuid not null default gen_random_uuid(), "caseId" uuid null, "kind" varchar not null, "party" varchar not null, "propertyDescription" text not null, "valueMicroUsd" numeric(40,0) not null, "legalAuthority" text not null, "rejectedAt" timestamptz(3) not null default now(), "reportId" uuid null, constraint "sanctions_rejection_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_sanctions_rejection_unreported" on "sanctions_rejection" ("rejectedAt") where "reportId" is null;`);
    this.addSql(`create index "IDX_sanctions_rejection_case" on "sanctions_rejection" ("caseId");`);

    this.addSql(`create table "member" ("id" uuid not null, "organizationId" uuid not null, "userId" uuid not null, "role" varchar not null default 'member', "createdAt" timestamptz(3) not null default now(), constraint "member_id_pk" primary key ("id"));`);
    this.addSql(`create index "member_userId_index" on "member" ("userId");`);
    this.addSql(`alter table "member" add constraint "member_organizationId_userId_unique" unique ("organizationId", "userId");`);

    this.addSql(`create table "member_access" ("id" uuid not null default gen_random_uuid(), "memberId" uuid not null, "projectId" uuid not null, "environmentIds" uuid[] null, "serviceIds" uuid[] null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "member_access_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_member_access_project" on "member_access" ("projectId");`);
    this.addSql(`alter table "member_access" add constraint "UQ_member_access_member_project" unique ("memberId", "projectId");`);

    this.addSql(`create table "machine_price_card" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "organizationId" uuid not null, "version" integer not null, "vcpuHourMicroUsd" numeric(40,0) not null, "memoryGibHourMicroUsd" numeric(40,0) not null, "gpuHourMicroUsd" numeric(40,0) not null, "diskGibMonthMicroUsd" numeric(40,0) not null, "vcpu" integer not null, "memoryGib" integer not null, "gpuCount" integer not null, "interruptibleBasisPoints" integer not null default 5000, "createdAt" timestamptz(3) not null default now(), "createdBy" uuid null, constraint "machine_price_card_id_pk" primary key ("id"));`);
    this.addSql(`alter table "machine_price_card" add constraint "UQ_machine_price_card_version" unique ("machineId", "version");`);

    this.addSql(`create table "machine_listing" ("machineId" uuid not null, "visibility" varchar not null default 'private', "currentPriceCardId" uuid null, "interruptibleEnabled" boolean not null default true, "monthlyTrafficCapGb" integer null, "trafficCapReachedAt" timestamptz(3) null, "trafficMonth" varchar null, "trafficBytes" bigint null, "trafficObservedThrough" timestamptz(3) null, "trafficEdgeObservedBytes" bigint null, "trafficReceiptObservedBytes" bigint null, "version" integer not null default 1, "updatedAt" timestamptz(3) not null default now(), constraint "machine_listing_machineId_pk" primary key ("machineId"));`);

    this.addSql(`create table "invitation" ("id" uuid not null, "organizationId" uuid not null, "email" varchar not null, "role" varchar null, "status" varchar not null default 'pending', "expiresAt" timestamptz(3) not null, "inviterId" uuid not null, "createdAt" timestamptz(3) not null default now(), constraint "invitation_id_pk" primary key ("id"));`);
    this.addSql(`create index "invitation_organizationId_index" on "invitation" ("organizationId");`);
    this.addSql(`create index "invitation_email_index" on "invitation" ("email");`);

    this.addSql(`create table "git_provider" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "createdBy" uuid null, "type" varchar not null, "name" varchar not null, "url" text not null, "sharedWithOrganization" boolean not null default false, "clientId" text not null, "encryptedCredentials" text not null, "account" text null, "accountId" text null, "namespaces" text[] not null, "installationId" varchar null, "appUrl" text null, "installationUrl" text null, "encryptedTokens" text null, "tokensExpireAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "git_provider_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_git_provider_organization_created" on "git_provider" ("organizationId", "createdAt", "id");`);

    this.addSql(`create table "environment" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "projectId" uuid not null, "name" text not null, "description" text null, "encryptedEnv" text null, "isDefault" boolean not null default false, "deployTarget" varchar not null default 'auto', "machineId" uuid null, "placement" jsonb not null default '{"locations":[],"interruptible":false}', "createdBy" uuid null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "environment_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_environment_organization" on "environment" ("organizationId");`);
    this.addSql(`create unique index "UQ_environment_project_default" on "environment" ("projectId") where "isDefault";`);
    this.addSql(`alter table "environment" add constraint "UQ_environment_project_name" unique ("projectId", "name");`);

    this.addSql(`create table "customer_refund" ("id" uuid not null default gen_random_uuid(), "customerOrganizationId" uuid not null, "chargeIds" jsonb not null default '[]', "amountMicroUsd" numeric(40,0) not null, "reason" varchar not null, "remedy" varchar not null, "hostReductionMicroUsd" numeric(40,0) not null, "marginMicroUsd" numeric(40,0) not null, "unbilledMicroUsd" numeric(40,0) not null, "consumptionTaxes" jsonb not null default '[]', "status" varchar not null, "safeTransactionJson" jsonb null, "treasuryTxHash" varchar(66) null, "note" text null, "requestedByUserId" uuid null, "createdAt" timestamptz(3) not null default now(), "paidAt" timestamptz(3) null, constraint "customer_refund_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_customer_refund_awaiting" on "customer_refund" ("createdAt") where "status" = 'awaiting_treasury';`);
    this.addSql(`create index "IDX_customer_refund_customer" on "customer_refund" ("customerOrganizationId", "createdAt");`);

    this.addSql(`create table "consumption_tax_remittance" ("id" uuid not null default gen_random_uuid(), "quarter" varchar not null, "amountMicroUsd" numeric(40,0) not null, "paymentReference" varchar not null, "note" text null, "recordedByUserId" uuid null, "reversesRemittanceId" uuid null, "createdAt" timestamptz(3) not null default now(), constraint "consumption_tax_remittance_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_consumption_tax_remittance_quarter" on "consumption_tax_remittance" ("quarter", "createdAt");`);
    this.addSql(`alter table "consumption_tax_remittance" add constraint "UQ_consumption_tax_remittance_reversal" unique ("reversesRemittanceId");`);

    this.addSql(`create table "consumption_tax_filing" ("id" uuid not null default gen_random_uuid(), "quarter" varchar not null, "figures" jsonb not null, "taxMicroUsd" numeric(40,0) not null, "filedByUserId" uuid null, "createdAt" timestamptz(3) not null default now(), constraint "consumption_tax_filing_id_pk" primary key ("id"));`);
    this.addSql(`alter table "consumption_tax_filing" add constraint "UQ_consumption_tax_filing_quarter" unique ("quarter");`);

    this.addSql(`create table "blocked_property_batch" ("id" uuid not null default gen_random_uuid(), "caseId" uuid not null, "kind" varchar not null, "earningsMicroUsd" numeric(40,0) not null, "unpostedMicroUsd" numeric(40,0) not null, "safeAddress" varchar(42) not null, "recipientAddress" varchar(42) null, "builtAt" timestamptz(3) not null default now(), "builtByUserId" uuid null, "executedAt" timestamptz(3) null, "executedTxHash" varchar(66) null, constraint "blocked_property_batch_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_blocked_property_batch_released" on "blocked_property_batch" ("caseId") where "kind" = 'release' and "executedAt" is not null;`);
    this.addSql(`create unique index "UQ_blocked_property_batch_open" on "blocked_property_batch" ("caseId", "kind") where "executedAt" is null;`);
    this.addSql(`alter table "blocked_property_batch" add constraint "UQ_blocked_property_batch_transaction" unique ("executedTxHash");`);

    this.addSql(`create table "auto_top_up" ("organizationId" uuid not null, "payerAddress" varchar(42) not null, "enabledByUserId" uuid null, "thresholdMicroUsd" numeric(40,0) null, "pausedAt" timestamptz(3) null, "lastAttemptAt" timestamptz(3) null, "lastTransactionHash" varchar(66) null, "lastFailedAt" timestamptz(3) null, "failure" varchar null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "auto_top_up_organizationId_payerAddress_pk" primary key ("organizationId", "payerAddress"));`);

    this.addSql(`create table "account" ("id" uuid not null default gen_random_uuid(), "accountId" varchar not null, "providerId" varchar not null, "accessToken" text null, "refreshToken" text null, "idToken" text null, "accessTokenExpiresAt" timestamptz(3) null, "refreshTokenExpiresAt" timestamptz(3) null, "scope" text null, "password" text null, "userId" uuid not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "account_id_pk" primary key ("id"));`);
    this.addSql(`create index "account_user_id_index" on "account" ("userId");`);
    this.addSql(`alter table "account" add constraint "account_provider_account_unique" unique ("providerId", "accountId");`);

    this.addSql(`create table "abuse_case" ("id" uuid not null default gen_random_uuid(), "ownerKind" "workload_owner_kind_enum" not null, "ownerId" varchar not null, "workloadId" varchar not null, "organizationId" uuid not null, "machineId" uuid null, "status" varchar not null default 'observed', "findings" jsonb not null, "firstSeenAt" timestamptz(3) not null, "lastSeenAt" timestamptz(3) not null, "throttledAt" timestamptz(3) null, "notifiedAt" timestamptz(3) null, "suspendedAt" timestamptz(3) null, "resolvedAt" timestamptz(3) null, "manual" boolean not null default false, "previewDisabledAt" timestamptz(3) null, "capsTightenedAt" timestamptz(3) null, "egressBlockedAt" timestamptz(3) null, "pausedAt" timestamptz(3) null, "terminatedAt" timestamptz(3) null, "organizationSuspendedAt" timestamptz(3) null, "referredAt" timestamptz(3) null, "resolvedBy" uuid null, "proposedAction" varchar null, "proposedAt" timestamptz(3) null, "reviewedBy" uuid null, "reviewedAt" timestamptz(3) null, "ncmecReportId" varchar null, "ncmecReportedAt" timestamptz(3) null, constraint "abuse_case_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_abuse_case_organization_status" on "abuse_case" ("organizationId", "status");`);
    this.addSql(`create index "IDX_abuse_case_last_seen" on "abuse_case" ("lastSeenAt", "id");`);
    this.addSql(`create index "IDX_abuse_case_status_last_seen" on "abuse_case" ("status", "lastSeenAt", "id");`);
    this.addSql(`create unique index "UQ_abuse_case_open_owner" on "abuse_case" ("ownerKind", "ownerId") where "status" <> 'resolved';`);

    this.addSql(`create table "abuse_report" ("id" uuid not null default gen_random_uuid(), "reporterType" varchar not null, "category" varchar not null, "status" varchar not null default 'received', "url" text null, "hostname" varchar null, "description" text not null, "reporterName" varchar null, "reporterEmail" varchar null, "reporterUserId" uuid null, "reporterOrganizationId" uuid null, "dmca" jsonb null, "ispComplaint" jsonb null, "ispOutcome" varchar null, "restricted" boolean not null default false, "abuseCaseId" uuid null, "workloadId" varchar null, "organizationId" uuid null, "machineId" uuid null, "dueAt" timestamptz(3) not null, "acknowledgedAt" timestamptz(3) null, "decidedAt" timestamptz(3) null, "decidedBy" uuid null, "decisionNote" text null, "counterNotice" jsonb null, "counterNoticeReceivedAt" timestamptz(3) null, "counterNoticeForwardedAt" timestamptz(3) null, "restoreAfter" timestamptz(3) null, "restoreBy" timestamptz(3) null, "courtActionFiledAt" timestamptz(3) null, "restoredAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "abuse_report_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_abuse_report_restore_after" on "abuse_report" ("restoreAfter") where "restoreAfter" is not null and "restoredAt" is null;`);
    this.addSql(`create index "IDX_abuse_report_case" on "abuse_report" ("abuseCaseId");`);
    this.addSql(`create index "IDX_abuse_report_status_due" on "abuse_report" ("status", "dueAt");`);

    this.addSql(`create table "abuse_evidence" ("id" uuid not null default gen_random_uuid(), "abuseCaseId" uuid not null, "kind" varchar not null, "restricted" boolean not null, "payload" jsonb not null, "retainUntil" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), constraint "abuse_evidence_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_abuse_evidence_retain" on "abuse_evidence" ("retainUntil");`);
    this.addSql(`create index "IDX_abuse_evidence_case" on "abuse_evidence" ("abuseCaseId");`);

    this.addSql(`create table "abuse_case_action" ("id" uuid not null default gen_random_uuid(), "abuseCaseId" uuid not null, "action" varchar not null, "actorId" uuid null, "note" text null, "createdAt" timestamptz(3) not null default now(), constraint "abuse_case_action_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_abuse_case_action_case" on "abuse_case_action" ("abuseCaseId", "createdAt");`);

    this.addSql(`create table "abuse_appeal" ("id" uuid not null default gen_random_uuid(), "abuseCaseId" uuid not null, "organizationId" uuid not null, "submittedBy" uuid null, "text" text not null, "submittedAt" timestamptz(3) not null default now(), "decision" varchar null, "decidedBy" uuid null, "decidedAt" timestamptz(3) null, "decisionReason" text null, constraint "abuse_appeal_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_abuse_appeal_submitted_by" on "abuse_appeal" ("submittedBy");`);
    this.addSql(`create unique index "UQ_abuse_appeal_open_case" on "abuse_appeal" ("abuseCaseId") where "decidedAt" is null;`);
    this.addSql(`create index "IDX_abuse_appeal_case" on "abuse_appeal" ("abuseCaseId", "submittedAt");`);

    this.addSql(`create table "verification_review" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "kind" varchar not null, "referenceId" uuid not null, "state" varchar not null default 'open', "openedAt" timestamptz(3) not null default now(), "resolvedAt" timestamptz(3) null, "resolvedBy" uuid null, "resolutionReason" varchar null, "forfeitedMicroUsd" numeric(40,0) null, constraint "verification_review_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_verification_review_opened" on "verification_review" ("openedAt", "id");`);
    this.addSql(`create index "IDX_verification_review_queue" on "verification_review" ("state", "openedAt");`);
    this.addSql(`alter table "verification_review" add constraint "UQ_verification_review_reference" unique ("machineId", "kind", "referenceId");`);

    this.addSql(`create table "banned_hardware" ("id" uuid not null default gen_random_uuid(), "kind" varchar not null, "valueDigest" varchar(64) not null, "machineId" uuid null, "reason" varchar(500) not null, "abuseCaseId" uuid null, "verificationReviewId" uuid null, "bannedBy" uuid not null, "bannedAt" timestamptz(3) not null default now(), "reviewAt" timestamptz(3) not null, constraint "banned_hardware_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_banned_hardware_review" on "banned_hardware" ("reviewAt");`);
    this.addSql(`alter table "banned_hardware" add constraint "UQ_banned_hardware_component" unique ("kind", "valueDigest");`);

    this.addSql(`create table "volume" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid null, "projectId" uuid null, "environmentId" uuid null, "serviceId" uuid null, "name" varchar not null, "sizeGiB" integer not null default 10, "filesystem" varchar not null default 'ext4', "generation" integer not null default 1, "targetSizeGiB" integer null, "attemptedSizeGiB" integer null, "attachmentGeneration" integer not null default 0, "activeAttachmentId" uuid null, "activeMachineId" uuid null, "homeMachineId" uuid null, "fencingToken" uuid null, "backupArtifactId" uuid null, "backupGeneration" integer null, "databaseData" jsonb null, "backupState" "volume_backup_state_enum" not null default 'none', "backupEnabled" boolean not null default true, "lastBackupAt" timestamptz(3) null, "backupErrorReason" text null, "backupFailureCount" integer not null default 0, "backupRetryAt" timestamptz(3) null, "backupFailingSince" timestamptz(3) null, "backupFailureNotifiedAt" timestamptz(3) null, "deletionRetryAt" timestamptz(3) null, "state" "volume_state_enum" not null default 'ready', "errorReason" varchar null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), "lastUsedAt" timestamptz(3) null, constraint "volume_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_volume_organization_list" on "volume" ("organizationId", "lastUsedAt" desc nulls last, "createdAt" desc, id desc);`);
    this.addSql(`create index "IDX_volume_home_machine" on "volume" ("homeMachineId") where "state" <> 'deleted';`);
    this.addSql(`create index "IDX_volume_pending_delete" on "volume" ("createdAt", "id") where "state" = 'pending_delete';`);
    this.addSql(`create unique index "UQ_volume_organization_name" on "volume" ("organizationId", "name") where "state" <> 'deleted';`);

    this.addSql(`create table "stale_volume_copy" ("volumeId" uuid not null, "machineId" uuid not null, "abandonedAt" timestamptz(3) not null default now(), "kept" boolean not null default false, "nextAttemptAt" timestamptz(3) not null default now(), constraint "stale_volume_copy_volumeId_machineId_pk" primary key ("volumeId", "machineId"));`);
    this.addSql(`create index "IDX_stale_volume_copy_next_attempt" on "stale_volume_copy" ("nextAttemptAt");`);

    this.addSql(`create table "service" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "environmentId" uuid not null, "kind" varchar not null, "name" text not null, "appName" varchar(47) not null, "description" text null, "icon" text null, "status" varchar not null default 'idle', "runtimeState" varchar not null default 'stopped', "runtimeStateCheckedAt" timestamptz(3) not null default now(), "deployTargetOverride" varchar null, "machineId" uuid null, "placementOverride" jsonb null, "cpu" integer not null default 2, "cpuClass" varchar not null default 'shared', "memoryGiB" integer not null default 4, "diskGiB" integer not null default 10, "gpu" integer not null default 0, "gpuType" varchar null, "interruptible" boolean not null default false, "replicas" integer not null default 1, "command" text null, "preDeployCommand" text null, "postDeployCommand" text null, "args" text[] null, "encryptedEnv" text null, "encryptedDeployedConfig" text null, "deployedVersionId" uuid null, "healthCheck" jsonb null, "restartPolicy" jsonb null, "stopGracePeriodSeconds" integer null, "shmSizeBytes" bigint null, "ulimits" jsonb null, "dataVolumeId" uuid null, "detachFromEnvironmentNetwork" boolean not null default false, "autoDeploy" boolean not null default true, "refreshToken" varchar not null, "createdBy" uuid null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "service_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_service_data_volume" on "service" ("dataVolumeId") where "dataVolumeId" is not null;`);
    this.addSql(`create index "IDX_service_organization_created" on "service" ("organizationId", "createdAt", "id");`);
    this.addSql(`alter table "service" add constraint "UQ_service_environment_name" unique ("environmentId", "name");`);
    this.addSql(`alter table "service" add constraint "UQ_service_refresh_token" unique ("refreshToken");`);
    this.addSql(`alter table "service" add constraint "UQ_service_app_name" unique ("appName");`);

    this.addSql(`create table "suspension_stopped_service" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid not null, "stoppedAt" timestamptz(3) not null, "restoreAttempts" integer not null default 0, constraint "suspension_stopped_service_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_suspension_stopped_service_organization" on "suspension_stopped_service" ("organizationId");`);
    this.addSql(`alter table "suspension_stopped_service" add constraint "UQ_suspension_stopped_service_service" unique ("serviceId");`);

    this.addSql(`create table "service_tag" ("id" uuid not null default gen_random_uuid(), "serviceId" uuid not null, "tagId" uuid not null, constraint "service_tag_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_service_tag_tag" on "service_tag" ("tagId");`);
    this.addSql(`alter table "service_tag" add constraint "UQ_service_tag" unique ("serviceId", "tagId");`);

    this.addSql(`create table "service_rollout" ("id" uuid not null default gen_random_uuid(), "serviceId" uuid not null, "deploymentId" uuid null, "machineId" uuid null, "holder" uuid not null, "stage" varchar not null, "strategy" varchar not null, "previousWorkloadIds" text[] not null, "encryptedRelease" text null, "encryptedPrevious" text null, "dataBackupArtifactId" uuid null, "failure" text null, "recoveries" integer not null default 0, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "service_rollout_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_service_rollout_stage" on "service_rollout" ("stage");`);
    this.addSql(`alter table "service_rollout" add constraint "UQ_service_rollout_service" unique ("serviceId");`);

    this.addSql(`create table "service_request_metric" ("serviceId" uuid not null, "startedAt" timestamptz(3) not null, "reporterId" uuid not null, "successes" integer not null, "redirects" integer not null, "clientErrors" integer not null, "serverErrors" integer not null, "latencyCounts" integer[] not null, constraint "service_request_metric_serviceId_startedAt_reporterId_pk" primary key ("serviceId", "startedAt", "reporterId"));`);
    this.addSql(`create index "IDX_service_request_metric_started_at" on "service_request_metric" ("startedAt");`);

    this.addSql(`create table "service_redirect" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid not null, "regex" text not null, "replacement" text not null, "permanent" boolean not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "service_redirect_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_service_redirect_service_created" on "service_redirect" ("serviceId", "createdAt");`);

    this.addSql(`create table "service_reachability" ("serviceId" uuid not null, "url" text not null, "failures" integer not null default 0, "successes" integer not null default 0, "unreachableSince" timestamptz(3) null, "failure" text null, "checkedAt" timestamptz(3) not null, "updatedAt" timestamptz(3) not null default now(), constraint "service_reachability_serviceId_pk" primary key ("serviceId"));`);

    this.addSql(`create table "service_patch" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid not null, "type" varchar not null, "filePath" text not null, "encryptedContent" text null, "enabled" boolean not null default true, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "service_patch_id_pk" primary key ("id"));`);
    this.addSql(`alter table "service_patch" add constraint "UQ_service_patch_file_path" unique ("serviceId", "filePath");`);

    this.addSql(`create table "service_mount" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid not null, "type" varchar not null, "volumeName" text null, "filePath" text null, "encryptedContent" text null, "mountPath" text not null, "serviceName" text null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "service_mount_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_service_mount_service_created" on "service_mount" ("serviceId", "createdAt");`);
    this.addSql(`create unique index "UQ_service_mount_service_name_path" on "service_mount" ("serviceId", "serviceName", "mountPath") where "serviceName" is not null;`);
    this.addSql(`create unique index "UQ_service_mount_path" on "service_mount" ("serviceId", "mountPath") where "serviceName" is null;`);

    this.addSql(`create table "service_maintenance" ("serviceId" uuid not null, "organizationId" uuid not null, "enabled" boolean not null, "html" text null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "service_maintenance_serviceId_pk" primary key ("serviceId"));`);

    this.addSql(`create table "service_basic_auth" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid not null, "username" text not null, "passwordHash" text not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "service_basic_auth_id_pk" primary key ("id"));`);
    this.addSql(`alter table "service_basic_auth" add constraint "UQ_service_basic_auth_username" unique ("serviceId", "username");`);

    this.addSql(`create table "service_backup" ("id" uuid not null default gen_random_uuid(), "appName" varchar not null, "cronExpression" text not null, "timezone" text not null default 'UTC', "enabled" boolean not null default true, "nextRunAt" timestamptz(3) null, "prefix" text not null default '/', "keepLatestCount" integer null, "maximumAgeDays" integer null, "maximumTotalSizeGiB" integer null, "missingAlertDays" integer null, "missingAlertAt" timestamptz(3) null, "lastSucceededAt" timestamptz(3) null, "pruneAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), "organizationId" uuid not null, "serviceId" uuid not null, "destinationId" uuid not null, "databaseName" text not null, "customName" text not null default '', "serviceName" text null, "engine" varchar null, "databaseUser" text null, "encryptedDatabasePassword" text null, constraint "service_backup_id_pk" primary key ("id"));`);
    this.addSql(`alter table "service_backup" add constraint "service_backup_appName_unique" unique ("appName");`);
    this.addSql(`create index "IDX_service_backup_due" on "service_backup" ("nextRunAt") where "enabled";`);
    this.addSql(`create index "IDX_service_backup_service_created" on "service_backup" ("serviceId", "createdAt", "id");`);

    this.addSql(`create table "schedule" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid not null, "name" text not null, "description" text not null default '', "cronExpression" text not null, "timezone" text not null default 'UTC', "shell" varchar not null default 'sh', "command" text not null, "serviceName" text null, "timeoutSeconds" integer not null default 3600, "enabled" boolean not null default true, "nextRunAt" timestamptz(3) null, "consecutiveFailures" integer not null default 0, "failingSince" timestamptz(3) null, "lastFailureNotifiedAt" timestamptz(3) null, "disabledReason" text null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "schedule_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_schedule_due" on "schedule" ("nextRunAt") where "enabled";`);
    this.addSql(`create index "IDX_schedule_service_created" on "schedule" ("serviceId", "createdAt", "id");`);

    this.addSql(`create table "preview_deployment" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid not null, "gitProviderId" uuid null, "appName" varchar not null, "status" varchar not null default 'idle', "repository" text not null, "branch" text not null, "commit" varchar not null, "pullRequestId" varchar not null, "pullRequestNumber" integer not null, "pullRequestTitle" text not null, "pullRequestUrl" text not null, "pullRequestAuthor" text not null, "pullRequestCommentId" varchar null, "checkedAt" timestamptz(3) not null default now(), "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "preview_deployment_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_preview_deployment_checked" on "preview_deployment" ("checkedAt", "id");`);
    this.addSql(`create index "IDX_preview_deployment_git_provider_pull_request" on "preview_deployment" ("gitProviderId", "pullRequestId");`);
    this.addSql(`alter table "preview_deployment" add constraint "UQ_preview_deployment_app_name" unique ("appName");`);
    this.addSql(`alter table "preview_deployment" add constraint "UQ_preview_deployment_pull_request" unique ("serviceId", "pullRequestId");`);

    this.addSql(`create table "database" ("serviceId" uuid not null, "engine" varchar not null, "image" text not null, "databaseName" text null, "databaseUser" text not null, "encryptedPassword" text null, "encryptedRootPassword" text null, "encryptedPendingPassword" text null, "pendingPasswordAccount" varchar null, "passwordChangeStartedAt" timestamptz(3) null, "passwordSettlementTriedAt" timestamptz(3) null, "rollbackActive" boolean not null default false, "replicaSets" boolean not null default false, "sqldNode" varchar null, "sqldPrimaryUrl" text null, "enableNamespaces" boolean not null default false, "tlsEnabled" boolean not null default false, "tlsCertificate" text null, "encryptedTlsKey" text null, constraint "database_serviceId_pk" primary key ("serviceId"));`);

    this.addSql(`create table "compose" ("serviceId" uuid not null, "repository" text null, "owner" text null, "branch" text null, "githubProviderId" uuid null, "githubRepositoryId" text null, "gitlabRepository" text null, "gitlabOwner" text null, "gitlabBranch" text null, "gitlabProviderId" uuid null, "bitbucketRepository" text null, "bitbucketOwner" text null, "bitbucketBranch" text null, "bitbucketProviderId" uuid null, "giteaRepository" text null, "giteaOwner" text null, "giteaBranch" text null, "giteaProviderId" uuid null, "customGitUrl" text null, "customGitBranch" text null, "customGitSshKeyId" uuid null, "watchPaths" text[] null, "triggerType" varchar not null default 'push', "cancelPreviousDeployments" varchar not null default 'queued', "enableSubmodules" boolean not null default false, "enableLfs" boolean not null default false, "lastSourceRevision" text null, "sourceType" varchar not null default 'github', "encryptedComposeFile" text null, "composePath" text not null default './docker-compose.yml', "createEnvFile" boolean not null default true, "templateId" varchar null, "preparationDeploymentId" uuid null, "preparationJobId" uuid null, "encryptedPrepared" text null, "encryptedLastDeployed" text null, constraint "compose_serviceId_pk" primary key ("serviceId"));`);
    this.addSql(`create index "compose_customGitSshKeyId_index" on "compose" ("customGitSshKeyId") where "customGitSshKeyId" is not null;`);
    this.addSql(`create index "compose_giteaProviderId_index" on "compose" ("giteaProviderId") where "giteaProviderId" is not null;`);
    this.addSql(`create index "compose_bitbucketProviderId_index" on "compose" ("bitbucketProviderId") where "bitbucketProviderId" is not null;`);
    this.addSql(`create index "compose_gitlabProviderId_index" on "compose" ("gitlabProviderId") where "gitlabProviderId" is not null;`);
    this.addSql(`create index "compose_githubProviderId_index" on "compose" ("githubProviderId") where "githubProviderId" is not null;`);

    this.addSql(`create table "application" ("serviceId" uuid not null, "repository" text null, "owner" text null, "branch" text null, "githubProviderId" uuid null, "githubRepositoryId" text null, "gitlabRepository" text null, "gitlabOwner" text null, "gitlabBranch" text null, "gitlabProviderId" uuid null, "bitbucketRepository" text null, "bitbucketOwner" text null, "bitbucketBranch" text null, "bitbucketProviderId" uuid null, "giteaRepository" text null, "giteaOwner" text null, "giteaBranch" text null, "giteaProviderId" uuid null, "customGitUrl" text null, "customGitBranch" text null, "customGitSshKeyId" uuid null, "watchPaths" text[] null, "triggerType" varchar not null default 'push', "cancelPreviousDeployments" varchar not null default 'queued', "enableSubmodules" boolean not null default false, "enableLfs" boolean not null default false, "lastSourceRevision" text null, "sourceType" varchar not null default 'github', "buildPath" text not null default '/', "gitlabBuildPath" text not null default '/', "bitbucketBuildPath" text not null default '/', "giteaBuildPath" text not null default '/', "customGitBuildPath" text null, "dockerImage" text null, "registryUsername" text null, "encryptedRegistryPassword" text null, "registryUrl" text null, "dockerfileContent" text null, "dropArchiveHash" varchar null, "dropBuildPath" text null, "buildType" varchar not null default 'railpack', "dockerfile" text null default 'Dockerfile', "dockerContextPath" text null, "dockerBuildStage" text null, "publishDirectory" text null, "isStaticSpa" boolean not null default false, "encryptedBuildArgs" text null, "encryptedBuildSecrets" text null, "createEnvFile" boolean not null default false, "cleanCache" boolean not null default false, "isPreviewDeploymentsActive" boolean not null default false, "encryptedPreviewEnv" text null, "encryptedPreviewBuildArgs" text null, "encryptedPreviewBuildSecrets" text null, "previewLabels" text[] null, "previewPort" integer not null default 3000, "previewPath" text not null default '/', "previewHttps" boolean not null default true, "previewLimit" integer not null default 3, "previewRequireCollaboratorPermissions" boolean not null default true, "previewJoinsEnvironmentNetwork" boolean not null default false, "rollbackActive" boolean not null default false, constraint "application_serviceId_pk" primary key ("serviceId"));`);
    this.addSql(`create index "application_customGitSshKeyId_index" on "application" ("customGitSshKeyId") where "customGitSshKeyId" is not null;`);
    this.addSql(`create index "application_giteaProviderId_index" on "application" ("giteaProviderId") where "giteaProviderId" is not null;`);
    this.addSql(`create index "application_bitbucketProviderId_index" on "application" ("bitbucketProviderId") where "bitbucketProviderId" is not null;`);
    this.addSql(`create index "application_gitlabProviderId_index" on "application" ("gitlabProviderId") where "gitlabProviderId" is not null;`);
    this.addSql(`create index "application_githubProviderId_index" on "application" ("githubProviderId") where "githubProviderId" is not null;`);

    this.addSql(`create table "machine_volume_reading" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "volumeId" uuid not null, "sizeGiB" integer not null, "sampledAt" timestamptz(3) not null, "signature" varchar(128) not null, "signerPublicKey" text not null, "receivedAt" timestamptz(3) not null default now(), constraint "machine_volume_reading_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_volume_reading_sampled" on "machine_volume_reading" ("sampledAt");`);
    this.addSql(`alter table "machine_volume_reading" add constraint "UQ_machine_volume_reading_sample" unique ("machineId", "volumeId", "sampledAt");`);

    this.addSql(`create table "volume_archive" ("id" uuid not null default gen_random_uuid(), "appName" varchar not null, "cronExpression" text not null, "timezone" text not null default 'UTC', "enabled" boolean not null default true, "nextRunAt" timestamptz(3) null, "prefix" text not null default '/', "keepLatestCount" integer null, "maximumAgeDays" integer null, "maximumTotalSizeGiB" integer null, "missingAlertDays" integer null, "missingAlertAt" timestamptz(3) null, "lastSucceededAt" timestamptz(3) null, "pruneAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), "organizationId" uuid not null, "serviceId" uuid not null, "destinationId" uuid not null, "name" text not null, "volumeName" text not null, "turnOff" boolean not null default false, constraint "volume_archive_id_pk" primary key ("id"));`);
    this.addSql(`alter table "volume_archive" add constraint "volume_archive_appName_unique" unique ("appName");`);
    this.addSql(`create index "IDX_volume_archive_due" on "volume_archive" ("nextRunAt") where "enabled";`);
    this.addSql(`create index "IDX_volume_archive_service_created" on "volume_archive" ("serviceId", "createdAt", "id");`);

    this.addSql(`create table "deployment" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "kind" varchar not null, "ownerKind" varchar not null, "serviceId" uuid null, "previewDeploymentId" uuid null, "serviceBackupId" uuid null, "volumeArchiveId" uuid null, "scheduleId" uuid null, "queueGroup" uuid null, "trigger" varchar null, "triggeredBy" text null, "apiKeyId" uuid null, "sourceCommit" varchar null, "title" text not null, "description" text not null default '', "freshVolumes" boolean not null default false, "status" varchar not null, "leaseOwner" varchar null, "leaseExpiresAt" timestamptz(3) null, "attempts" integer not null default 0, "machineJobId" uuid null, "buildId" uuid null, "rollbackId" uuid null, "machineId" uuid null, "startedAt" timestamptz(3) null, "rolloutStartedAt" timestamptz(3) null, "finishedAt" timestamptz(3) null, "errorMessage" text null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "deployment_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_deployment_status_lease" on "deployment" ("status", "leaseExpiresAt");`);
    this.addSql(`create index "IDX_deployment_machine_status" on "deployment" ("machineId", "status");`);
    this.addSql(`create index "IDX_deployment_api_key" on "deployment" ("apiKeyId") where "apiKeyId" is not null;`);
    this.addSql(`create index "IDX_deployment_rollback" on "deployment" ("rollbackId") where "rollbackId" is not null;`);
    this.addSql(`create index "IDX_deployment_machine_job" on "deployment" ("machineJobId");`);
    this.addSql(`create index "IDX_deployment_schedule_created" on "deployment" ("scheduleId", "createdAt", "id");`);
    this.addSql(`create index "IDX_deployment_volume_archive_created" on "deployment" ("volumeArchiveId", "createdAt", "id");`);
    this.addSql(`create index "IDX_deployment_service_backup_created" on "deployment" ("serviceBackupId", "createdAt", "id");`);
    this.addSql(`create index "IDX_deployment_preview_created" on "deployment" ("previewDeploymentId", "createdAt", "id");`);
    this.addSql(`create index "IDX_deployment_service_created" on "deployment" ("serviceId", "createdAt", "id");`);
    this.addSql(`create index "IDX_deployment_organization_created" on "deployment" ("organizationId", "createdAt", "id");`);
    this.addSql(`create index "IDX_deployment_queue" on "deployment" ("status", "queueGroup", "createdAt", "id");`);

    this.addSql(`create table "rollback" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid null, "version" integer not null, "deploymentId" uuid null, "versionId" uuid not null, "state" varchar not null, "images" jsonb not null, "imageSizesGiB" jsonb not null, "encryptedConfig" text null, "copyCheckedAt" timestamptz(3) null, "removedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "rollback_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_rollback_removed" on "rollback" ("removedAt", "id");`);
    this.addSql(`create index "IDX_rollback_copying" on "rollback" ("copyCheckedAt", "createdAt") where "state" = 'copying' and "removedAt" is null;`);
    this.addSql(`create index "IDX_rollback_organization" on "rollback" ("organizationId");`);
    this.addSql(`create index "IDX_rollback_deployment" on "rollback" ("deploymentId") where "deploymentId" is not null;`);
    this.addSql(`alter table "rollback" add constraint "UQ_rollback_service_version" unique ("serviceId", "version");`);

    this.addSql(`create table "deployment_command" ("id" uuid not null default gen_random_uuid(), "deploymentId" uuid not null, "phase" varchar not null, "machineJobId" uuid not null, "outcome" varchar null, "failure" text null, "startedAt" timestamptz(3) not null, "finishedAt" timestamptz(3) null, constraint "deployment_command_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_deployment_command_machine_job" on "deployment_command" ("machineJobId");`);
    this.addSql(`alter table "deployment_command" add constraint "UQ_deployment_command_phase" unique ("deploymentId", "phase");`);

    this.addSql(`create table "build" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid null, "previewDeploymentId" uuid null, "deploymentId" uuid null, "containerName" varchar not null, "kind" varchar not null, "status" varchar not null, "sourceUrl" text null, "sourceRevision" varchar null, "repository" text not null, "digest" varchar null, "sizeGiB" double precision null, "inputsDigest" varchar null, "workloadId" uuid not null, "machineJobId" uuid not null, "machineId" uuid not null, "errorMessage" text null, "startedAt" timestamptz(3) not null, "finishedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "build_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_build_inputs" on "build" ("serviceId", "containerName", "inputsDigest");`);
    this.addSql(`create index "IDX_build_status" on "build" ("status", "createdAt");`);
    this.addSql(`create index "IDX_build_service_created" on "build" ("serviceId", "createdAt", "id");`);
    this.addSql(`create index "IDX_build_machine_job" on "build" ("machineJobId");`);
    this.addSql(`alter table "build" add constraint "UQ_build_deployment_container" unique ("deploymentId", "containerName");`);

    this.addSql(`create table "volume_backup" ("artifactId" uuid not null, "volumeId" uuid not null, "organizationId" uuid not null, "workloadId" uuid not null, "machineId" uuid not null, "backupGeneration" integer not null, "attachmentGeneration" integer not null, "fencingToken" uuid not null, "baseArtifactId" uuid null, "chainDepth" integer not null, "dataKeyCiphertext" text not null, "state" "volume_backup_state_enum" not null, "packSizeBytes" bigint null, "manifestSizeBytes" bigint null, "changedBytes" bigint null, "referencedArtifactIds" uuid[] not null, "expectedVolumeSizeBytes" bigint not null, "errorReason" text null, "completedAt" timestamptz(3) null, "prunedAt" timestamptz(3) null, "sealedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "volume_backup_artifactId_pk" primary key ("artifactId"));`);
    this.addSql(`create index "IDX_volume_backup_unsealed" on "volume_backup" ("completedAt") where "state" = 'completed' and "sealedAt" is null;`);
    this.addSql(`create index "IDX_volume_backup_organization_state" on "volume_backup" ("organizationId", "state");`);
    this.addSql(`create index "IDX_volume_backup_workload_state" on "volume_backup" ("workloadId", "state");`);
    this.addSql(`alter table "volume_backup" add constraint "UQ_volume_backup_generation" unique ("volumeId", "backupGeneration");`);

    this.addSql(`create table "wallet_transaction" ("id" uuid not null default gen_random_uuid(), "teamWalletId" uuid not null, "submittedByUserId" uuid null, "signerAddress" varchar(42) not null, "signerPublicKeyX" varchar(66) not null, "signerPublicKeyY" varchar(66) not null, "signerVerifiers" text not null, "safeNonce" numeric(40,0) not null, "to" varchar(42) not null, "data" text not null, "operation" integer not null, "safeTxHash" varchar(66) not null, "feeMicroUsd" numeric(40,0) not null, "feePaidMicroUsd" numeric(40,0) null, "signatures" text not null, "recoveryOwnerKind" varchar null, "recoveryOwnerAddress" varchar(42) null, "status" varchar not null, "transactionHash" varchar(66) null, "error" text null, "relayAttempts" integer not null default 0, "relayAttemptedAt" timestamptz(3) null, "settledAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "wallet_transaction_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_wallet_transaction_open" on "wallet_transaction" ("createdAt") where "status" in ('queued', 'sent');`);
    this.addSql(`create index "IDX_wallet_transaction_wallet_created" on "wallet_transaction" ("teamWalletId", "createdAt");`);
    this.addSql(`alter table "wallet_transaction" add constraint "UQ_wallet_transaction_safe_tx_hash" unique ("teamWalletId", "safeTxHash");`);

    this.addSql(`create table "settlement_transaction" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "kind" varchar not null, "transactionHash" varchar(66) not null, "relayerAddress" varchar(42) not null, "nonce" integer not null, "signedTransaction" text not null, "initialMaxFeePerGas" numeric(40,0) not null, "replacedTransactionHashes" jsonb not null default '[]', "signedAt" timestamptz(3) not null, "status" varchar not null, "walletTransactionId" uuid null, "hostAddress" varchar(42) null, "error" text null, "sentAt" timestamptz(3) not null, "settledAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "settlement_transaction_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_settlement_transaction_relayer_nonce" on "settlement_transaction" ("chainId", "relayerAddress", "nonce") where "status" <> 'dropped';`);
    this.addSql(`create index "IDX_settlement_transaction_kind" on "settlement_transaction" ("kind", "sentAt");`);
    this.addSql(`create index "IDX_settlement_transaction_wallet_transaction" on "settlement_transaction" ("walletTransactionId") where "walletTransactionId" is not null;`);
    this.addSql(`create index "IDX_settlement_transaction_reverted" on "settlement_transaction" ("chainId", "settledAt") where "status" = 'reverted';`);
    this.addSql(`create index "IDX_settlement_transaction_contract" on "settlement_transaction" ("chainId", "contractAddress", "status");`);
    this.addSql(`create index "IDX_settlement_transaction_pending" on "settlement_transaction" ("sentAt") where "status" = 'pending';`);
    this.addSql(`alter table "settlement_transaction" add constraint "UQ_settlement_transaction_hash" unique ("chainId", "transactionHash");`);

    this.addSql(`create table "host_withdrawal" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "hostAddress" varchar(42) not null, "hostOrganizationId" uuid null, "payoutAddress" varchar(42) not null, "amountMicroUsd" numeric(40,0) not null, "relayFeeMicroUsd" numeric(40,0) not null, "source" varchar not null, "transactionId" uuid null, "txHash" varchar(66) not null, "logIndex" integer not null, "blockTime" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), constraint "host_withdrawal_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_host_withdrawal_host_address" on "host_withdrawal" ("hostAddress", "blockTime");`);
    this.addSql(`create index "IDX_host_withdrawal_host" on "host_withdrawal" ("hostOrganizationId", "blockTime");`);
    this.addSql(`alter table "host_withdrawal" add constraint "UQ_host_withdrawal_log" unique ("chainId", "txHash", "logIndex");`);

    this.addSql(`create table "host_payout_registration" ("id" uuid not null default gen_random_uuid(), "chainId" integer not null, "contractAddress" varchar(42) not null, "machineId" uuid not null, "hostAddress" varchar(42) not null, "payoutAddress" varchar(42) not null, "nonce" numeric(40,0) not null, "deadline" timestamptz(3) not null, "signature" text not null, "status" varchar not null, "transactionId" uuid null, "error" text null, "settledAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "host_payout_registration_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_host_payout_registration_transaction" on "host_payout_registration" ("transactionId");`);
    this.addSql(`create index "IDX_host_payout_registration_machine" on "host_payout_registration" ("machineId", "createdAt");`);
    this.addSql(`create unique index "UQ_host_payout_registration_open" on "host_payout_registration" ("chainId", "contractAddress", "hostAddress") where "status" in ('queued', 'sent');`);

    this.addSql(`create table "earnings_reduction" ("id" uuid not null default gen_random_uuid(), "hostAddress" varchar(42) not null, "hostOrganizationId" uuid not null, "amountMicroUsd" numeric(40,0) not null, "reducedMicroUsd" numeric(40,0) null, "settledAt" timestamptz(3) null, "reason" varchar not null, "ref" varchar(66) not null, "chargeIds" jsonb not null default '[]', "customerRefundId" uuid null, "sanctionsCaseId" uuid null, "transactionId" uuid null, "createdByUserId" uuid null, "createdAt" timestamptz(3) not null default now(), constraint "earnings_reduction_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_earnings_reduction_open" on "earnings_reduction" ("createdAt", "id") where "settledAt" is null;`);
    this.addSql(`create index "IDX_earnings_reduction_sanctions_case" on "earnings_reduction" ("sanctionsCaseId");`);
    this.addSql(`create index "IDX_earnings_reduction_transaction" on "earnings_reduction" ("transactionId");`);
    this.addSql(`create index "IDX_earnings_reduction_refund" on "earnings_reduction" ("customerRefundId");`);
    this.addSql(`create index "IDX_earnings_reduction_host" on "earnings_reduction" ("hostOrganizationId", "createdAt");`);
    this.addSql(`alter table "earnings_reduction" add constraint "UQ_earnings_reduction_ref" unique ("ref", "hostAddress");`);

    this.addSql(`create table "host_offset" ("id" uuid not null default gen_random_uuid(), "hostOrganizationId" uuid not null, "amountMicroUsd" numeric(40,0) not null, "remainingMicroUsd" numeric(40,0) not null, "reason" varchar not null, "earningsReductionId" uuid null, "customerRefundId" uuid null, "sanctionsCaseId" uuid null, "chargeIds" jsonb not null default '[]', "createdByUserId" uuid null, "createdAt" timestamptz(3) not null default now(), "expiresAt" timestamptz(3) not null, constraint "host_offset_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_host_offset_refund" on "host_offset" ("customerRefundId");`);
    this.addSql(`create index "IDX_host_offset_host" on "host_offset" ("hostOrganizationId", "createdAt");`);
    this.addSql(`create index "IDX_host_offset_open" on "host_offset" ("hostOrganizationId", "createdAt", "id") where "remainingMicroUsd" > 0;`);

    this.addSql(`create table "earnings_posting" ("id" uuid not null default gen_random_uuid(), "collectionRef" varchar(66) not null, "collectionRunId" uuid null, "totalMicroUsd" numeric(40,0) not null, "itemCount" integer not null, "plan" jsonb not null, "transactionId" uuid null, "status" varchar not null, "postedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "earnings_posting_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_earnings_posting_transaction" on "earnings_posting" ("transactionId");`);
    this.addSql(`create index "IDX_earnings_posting_status" on "earnings_posting" ("status", "createdAt");`);
    this.addSql(`alter table "earnings_posting" add constraint "UQ_earnings_posting_collection_ref" unique ("collectionRef");`);

    this.addSql(`create table "earnings_posting_item" ("id" uuid not null default gen_random_uuid(), "postingId" uuid not null, "hostAddress" varchar(42) not null, "hostOrganizationId" uuid not null, "machineId" uuid not null, "amountMicroUsd" numeric(40,0) not null, "unlockAt" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), constraint "earnings_posting_item_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_earnings_posting_item_host_address" on "earnings_posting_item" ("hostAddress", "createdAt");`);
    this.addSql(`create index "IDX_earnings_posting_item_host" on "earnings_posting_item" ("hostOrganizationId", "createdAt");`);
    this.addSql(`create index "IDX_earnings_posting_item_posting" on "earnings_posting_item" ("postingId");`);

    this.addSql(`create table "webhook_endpoint" ("id" uuid not null default gen_random_uuid(), "enabled" boolean not null default true, "disabledReason" varchar null, "disabledAt" timestamptz(3) null, "failingSince" timestamptz(3) null, "lastError" text null, "lastSucceededAt" timestamptz(3) null, "organizationId" uuid not null, "url" varchar(2048) not null, "description" varchar(512) null, "eventTypes" text[] not null, "secretVersion" integer not null, "encryptedSecret" text not null, "previousEncryptedSecret" text null, "previousSecretExpiresAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "webhook_endpoint_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_webhook_endpoint_organization_created" on "webhook_endpoint" ("organizationId", "createdAt");`);

    this.addSql(`create table "delivery" ("id" uuid not null default gen_random_uuid(), "kind" varchar not null, "organizationId" uuid not null, "messageId" uuid not null, "endpointId" uuid null, "channelId" uuid null, "userId" uuid null, "status" varchar not null default 'pending', "attempts" integer not null default 0, "nextTrigger" varchar not null default 'scheduled', "nextAttemptAt" timestamptz(3) null, "lockId" uuid null, "lockedUntil" timestamptz(3) null, "lastAttemptAt" timestamptz(3) null, "lastResponseStatus" integer null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "delivery_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_delivery_user" on "delivery" ("userId") where "userId" is not null;`);
    this.addSql(`create index "IDX_delivery_channel_created" on "delivery" ("channelId", "createdAt") where "channelId" is not null;`);
    this.addSql(`create index "IDX_delivery_endpoint_created" on "delivery" ("endpointId", "createdAt") where "endpointId" is not null;`);
    this.addSql(`create index "IDX_delivery_dispatch" on "delivery" ("kind", "nextAttemptAt") where "status" = 'pending';`);
    this.addSql(`alter table "delivery" add constraint "UQ_delivery_message_user" unique ("messageId", "userId");`);
    this.addSql(`alter table "delivery" add constraint "UQ_delivery_message_channel" unique ("messageId", "channelId");`);
    this.addSql(`alter table "delivery" add constraint "UQ_delivery_message_endpoint" unique ("messageId", "endpointId");`);

    this.addSql(`create table "delivery_attempt" ("id" uuid not null default gen_random_uuid(), "deliveryId" uuid not null, "trigger" varchar not null, "succeeded" boolean not null, "responseStatus" integer null, "responseBody" text null, "error" text null, "durationMilliseconds" integer not null, "createdAt" timestamptz(3) not null default now(), constraint "delivery_attempt_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_delivery_attempt_delivery_created" on "delivery_attempt" ("deliveryId", "createdAt");`);

    this.addSql(`create table "workload" ("id" varchar not null default gen_random_uuid(), "organizationId" uuid not null, "ownerKind" "workload_owner_kind_enum" not null, "ownerId" varchar not null, "deploymentId" uuid null, "replicaIndex" integer not null default 0, "name" varchar not null, "machineId" uuid null, "prevMachineId" uuid null, "placementKind" varchar not null default 'flexible', "apiKeyId" uuid null, "pinnedMachineId" uuid null, "placementCategory" varchar null, "placementLocations" text[] not null default '{}', "placementWholeMachine" boolean not null default false, "placementInterruptible" boolean not null default false, "originLatitude" double precision null, "originLongitude" double precision null, "placementMinimumTier" varchar null, "placementMinimumGpuMemoryGib" integer null, "maxHourlyPriceMicroUsd" numeric(40,0) null, "startWaitUntil" timestamptz(3) null, "mode" "workload_mode_enum" not null, "capabilities" jsonb not null default '[]', "state" "workload_state_enum" not null default 'unknown', "desiredState" "workload_desiredstate_enum" not null default 'started', "stopRequest" jsonb null, "snapshot" varchar null, "sourceImage" varchar null, "osUser" varchar null, "errorReason" varchar null, "terminationReason" "workload_termination_reason_enum" null, "terminationExitCode" integer null, "terminationSignal" varchar(16) null, "terminationMessage" varchar(1024) null, "terminatedAt" timestamptz(3) null, "workloadRestartCount" integer not null default 0, "restartLimitReached" boolean not null default false, "fundsStoppedAt" timestamptz(3) null, "preemptedAt" timestamptz(3) null, "recoverable" boolean not null default false, "pausedForPayment" boolean not null default false, "env" jsonb not null default '{}', "processSettings" jsonb null, "entrypoint" jsonb null, "networkBlockAll" boolean not null default false, "networkAllowList" varchar null, "domainAllowList" varchar null, "egressBandwidthBps" double precision null, "networkThrottleBandwidthBps" double precision null, "egressTierBandwidthBps" double precision null, "networkThrottleConnectionsPerSecond" integer null, "abuseEgressBlock" boolean not null default false, "abuseHold" boolean not null default false, "backupRegistryId" varchar null, "backupSnapshot" varchar null, "lastBackupAt" timestamptz(3) null, "backupSizeBytes" bigint null, "backupState" "workload_backupstate_enum" not null default 'none', "backupErrorReason" text null, "backupErrorCode" text null, "cpu" integer not null default 2, "cpuClass" varchar not null default 'dedicated', "gpu" integer not null default 0, "gpu_type" varchar null, "mem" integer not null default 4, "disk" integer not null default 10, "requestedResources" jsonb null, "volumes" jsonb not null default '[]', "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), "stateChangedAt" timestamptz(3) not null default now(), "pending" boolean not null default false, "buildInfoSnapshotRef" varchar null, "daemonVersion" varchar null, "specGeneration" integer not null default 0, "runtimeLifecycle" "workload_lifecycle_enum" null, "runtimeSpec" jsonb null, "runtimeSpecDigest" varchar(64) null, "runtimeDirectives" jsonb null, "runtimeRegistries" jsonb null, "encryptedSecretEnv" text null, constraint "workload_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_workload_api_key" on "workload" ("apiKeyId") where "apiKeyId" is not null;`);
    this.addSql(`create index "idx_workload_volumes_gin" on "workload" using gin ("volumes" jsonb_path_ops) where "desiredState" <> 'destroyed';`);
    this.addSql(`create index "workload_buildinfosnapshotref_idx" on "workload" ("buildInfoSnapshotRef") where "buildInfoSnapshotRef" is not null;`);
    this.addSql(`create index "idx_workload_recoverable" on "workload" ("id") where "recoverable" = true;`);
    this.addSql(`create index "IDX_workload_pending_machine_updated" on "workload" ("machineId", "updatedAt", "id") where "pending" = true;`);
    this.addSql(`create index "workload_pending_idx" on "workload" ("id") where "pending" = true;`);
    this.addSql(`create index "workload_active_only_idx" on "workload" ("id") where "state" <> all (array['destroyed'::workload_state_enum, 'archived'::workload_state_enum]);`);
    this.addSql(`create index "IDX_workload_start_wait" on "workload" ("startWaitUntil") where "startWaitUntil" is not null;`);
    this.addSql(`create index "IDX_workload_destroyed_backup" on "workload" ("id") where "state" = 'destroyed' and "backupRegistryId" is not null;`);
    this.addSql(`create index "IDX_workload_backup_retry" on "workload" ("id") where "backupState" = 'error' and "desiredState" <> 'destroyed';`);
    this.addSql(`create index "IDX_workload_backup_in_progress" on "workload" ("id") where "backupState" = 'in_progress' and "desiredState" <> 'destroyed';`);
    this.addSql(`create index "IDX_workload_lifecycle_pending" on "workload" ("state", "desiredState", "id") where "pending" = false;`);
    this.addSql(`create index "workload_machine_state_desired_idx" on "workload" ("machineId", "state", "desiredState") where "pending" = false;`);
    this.addSql(`create index "workload_backupstate_idx" on "workload" ("backupState");`);
    this.addSql(`create index "workload_resources_idx" on "workload" ("cpu", "mem", "disk", "gpu");`);
    this.addSql(`create index "IDX_workload_organization_state_created" on "workload" ("organizationId", "state", "createdAt", "id");`);
    this.addSql(`create index "workload_machine_state_idx" on "workload" ("machineId", "state");`);
    this.addSql(`create index "workload_machineid_idx" on "workload" ("machineId", "id");`);
    this.addSql(`create index "workload_snapshot_idx" on "workload" ("snapshot");`);
    this.addSql(`create index "workload_desiredstate_idx" on "workload" ("desiredState");`);
    this.addSql(`create index "workload_state_idx" on "workload" ("state");`);
    this.addSql(`create index "IDX_workload_funds_stopped" on "workload" ("organizationId") where "fundsStoppedAt" is not null;`);
    this.addSql(`create index "IDX_workload_preempted" on "workload" ("preemptedAt") where "preemptedAt" is not null;`);
    this.addSql(`create unique index "UQ_workload_id_organization" on "workload" ("id", "organizationId");`);
    this.addSql(`create index "IDX_workload_deployment" on "workload" ("deploymentId") where "deploymentId" is not null;`);
    this.addSql(`create index "IDX_workload_owner" on "workload" ("ownerKind", "ownerId");`);

    this.addSql(`create table "sandbox" ("id" varchar not null, "workloadId" varchar not null, "organizationId" uuid not null, "environmentId" uuid null, "joinEnvironmentNetwork" boolean not null default false, "name" varchar not null, "labels" jsonb not null default '{}', "autoStopInterval" integer not null default 15, "autoArchiveInterval" integer not null default 0, "autoDeleteInterval" integer not null default -1, "usesSecrets" boolean not null default false, "stoppedAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "sandbox_id_pk" primary key ("id"));`);
    this.addSql(`alter table "sandbox" add constraint "UQ_sandbox_workload" unique ("workloadId");`);
    this.addSql(`create index "IDX_sandbox_environment_created" on "sandbox" ("environmentId", "createdAt");`);
    this.addSql(`create index "IDX_sandbox_labels" on "sandbox" using gin ("labels" jsonb_path_ops);`);
    this.addSql(`alter table "sandbox" add constraint "UQ_sandbox_organization_name" unique ("organizationId", "name");`);

    this.addSql(`create table "sandbox_fork" ("id" uuid not null default gen_random_uuid(), "parentId" varchar not null, "childId" varchar not null, "createdAt" timestamptz(3) not null default now(), constraint "sandbox_fork_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_sandbox_fork_parent" on "sandbox_fork" ("parentId", "createdAt", "id");`);
    this.addSql(`alter table "sandbox_fork" add constraint "sandbox_fork_childId_unique" unique ("childId");`);

    this.addSql(`create table "domain" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "ownerKind" varchar not null, "serviceId" uuid null, "previewDeploymentId" uuid null, "sandboxId" varchar null, "host" varchar(253) not null, "path" text not null, "internalPath" text not null, "stripPath" boolean not null, "port" integer not null, "https" boolean not null, "noIndex" boolean not null, "enabled" boolean not null, "certificateType" varchar not null, "serviceName" text null, "verificationState" varchar not null, "verificationStartedAt" timestamptz(3) not null, "ownershipToken" uuid null, "ownershipVerifiedAt" timestamptz(3) null, "originHostname" varchar(253) null, "providerId" varchar null, "providerHostnameStatus" varchar null, "certificateStatus" varchar null, "verificationRecords" jsonb not null default '[]', "activatedAt" timestamptz(3) null, "lastSynchronizedAt" timestamptz(3) null, "lastError" varchar(1000) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "domain_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_domain_origin_hostname" on "domain" ("originHostname");`);
    this.addSql(`create index "IDX_domain_host" on "domain" ("host");`);
    this.addSql(`create index "IDX_domain_sandbox_created" on "domain" ("sandboxId", "createdAt");`);
    this.addSql(`create index "IDX_domain_verification_due" on "domain" ("certificateType", "lastSynchronizedAt");`);
    this.addSql(`create index "IDX_domain_organization_certificate" on "domain" ("organizationId", "certificateType");`);
    this.addSql(`create index "IDX_domain_preview_deployment" on "domain" ("previewDeploymentId");`);
    this.addSql(`create index "IDX_domain_service_created" on "domain" ("serviceId", "createdAt");`);
    this.addSql(`create unique index "UQ_domain_route" on "domain" ("host", "path") where "enabled" and ("certificateType" = 'platform' or "ownershipVerifiedAt" is not null);`);

    this.addSql(`create table "machine_spot_check" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "workloadId" varchar null, "state" varchar not null default 'scheduled', "nonce" varchar(64) not null, "scheduledAt" timestamptz(3) not null, "startedAt" timestamptz(3) null, "completedAt" timestamptz(3) null, "measurements" jsonb null, "canaryStartedAt" timestamptz(3) null, "canaryFinishedAt" timestamptz(3) null, "canaryUploadBytes" numeric(40,0) null, "canaryDownloadBytes" numeric(40,0) null, "failureReasons" text[] not null default '{}', constraint "machine_spot_check_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_spot_check_workload" on "machine_spot_check" ("workloadId");`);
    this.addSql(`create index "IDX_machine_spot_check_machine" on "machine_spot_check" ("machineId", "completedAt");`);
    this.addSql(`create index "IDX_machine_spot_check_schedule" on "machine_spot_check" ("state", "scheduledAt");`);
    this.addSql(`create unique index "UQ_machine_spot_check_open" on "machine_spot_check" ("machineId") where "state" in ('scheduled', 'running');`);

    this.addSql(`create table "exposure" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "workloadId" varchar not null, "ownerKind" varchar not null, "sandboxId" varchar null, "serviceId" uuid null, "previewDeploymentId" uuid null, "domainId" uuid null, "domainRoute" jsonb null, "publicPortReservationId" uuid null, "name" varchar(64) not null, "kind" varchar not null, "protocol" varchar not null, "visibility" varchar null, "systemService" varchar null, "targetHost" varchar(253) not null default 'runtime', "targetReference" varchar(512) null, "targetPort" integer not null, "policy" jsonb not null, "desiredState" varchar not null default 'active', "observedState" varchar not null default 'pending', "generation" integer not null default 1, "platformHostname" varchar(253) null, "dnsHostname" varchar(253) null, "lastError" varchar(1000) null, "deletionRequestedAt" timestamptz(3) null, "systemRequestedUntil" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "exposure_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_exposure_system_service" on "exposure" ("workloadId", "systemService") where "systemService" is not null and "desiredState" <> 'deleted';`);
    this.addSql(`create index "IDX_exposure_preview_deployment" on "exposure" ("previewDeploymentId");`);
    this.addSql(`create index "IDX_exposure_service" on "exposure" ("serviceId");`);
    this.addSql(`create index "IDX_exposure_sandbox" on "exposure" ("sandboxId");`);
    this.addSql(`create index "IDX_exposure_workload" on "exposure" ("workloadId");`);
    this.addSql(`create index "IDX_exposure_domain" on "exposure" ("domainId") where "domainId" is not null;`);
    this.addSql(`create index "IDX_exposure_public_port_reservation" on "exposure" ("publicPortReservationId") where "publicPortReservationId" is not null;`);
    this.addSql(`create unique index "UQ_exposure_workload_port_reservation" on "exposure" ("workloadId", "publicPortReservationId") where "publicPortReservationId" is not null and "desiredState" <> 'deleted';`);
    this.addSql(`create unique index "UQ_exposure_workload_domain" on "exposure" ("workloadId", "domainId") where "domainId" is not null and "desiredState" <> 'deleted';`);
    this.addSql(`create index "IDX_exposure_organization_state" on "exposure" ("organizationId", "observedState");`);
    this.addSql(`create index "IDX_exposure_dns_hostname" on "exposure" ("dnsHostname") where "dnsHostname" is not null and "desiredState" <> 'deleted';`);
    this.addSql(`create unique index "UQ_exposure_platform_hostname" on "exposure" ("platformHostname") where "platformHostname" is not null and "desiredState" <> 'deleted';`);
    this.addSql(`create unique index "UQ_exposure_backend_fence" on "exposure" ("id", "workloadId", "generation", "protocol", "targetPort");`);
    this.addSql(`create unique index "UQ_exposure_name" on "exposure" ("workloadId", "name") where "desiredState" <> 'deleted';`);

    this.addSql(`create table "public_port_reservation" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "exposureId" uuid null, "protocol" varchar not null, "port" integer not null, "createdAt" timestamptz(3) not null default now(), constraint "public_port_reservation_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_public_port_reservation_organization" on "public_port_reservation" ("organizationId");`);
    this.addSql(`alter table "public_port_reservation" add constraint "UQ_public_port_reservation_exposure" unique ("exposureId");`);
    this.addSql(`alter table "public_port_reservation" add constraint "UQ_public_port_reservation_port" unique ("protocol", "port");`);

    this.addSql(`create table "service_port" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "serviceId" uuid not null, "reservationId" uuid not null, "publishedPort" integer not null, "requestedPort" integer null, "targetPort" integer not null, "protocol" varchar not null, "serviceName" text null, "declared" boolean not null default false, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "service_port_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_service_port_reservation" on "service_port" ("reservationId");`);
    this.addSql(`create index "IDX_service_port_service_created" on "service_port" ("serviceId", "createdAt");`);

    this.addSql(`create table "exposure_reconciliation" ("exposureId" uuid not null, "requestedGeneration" integer not null, "attempt" integer not null default 0, "availableAt" timestamptz(3) not null default current_timestamp, "claimToken" uuid null, "claimExpiresAt" timestamptz(3) null, "lastError" varchar(1000) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "exposure_reconciliation_exposureId_pk" primary key ("exposureId"));`);
    this.addSql(`create index "IDX_exposure_reconciliation_available" on "exposure_reconciliation" ("availableAt");`);

    this.addSql(`create table "workload_connection_record" ("id" uuid not null default gen_random_uuid(), "workloadId" varchar not null, "workloadKind" varchar not null, "organizationId" uuid not null, "machineId" uuid not null, "destinationAddress" varchar not null, "destinationPort" integer not null, "protocol" varchar not null, "bucketStart" timestamptz(3) not null, "firstSeenAt" timestamptz(3) not null, "lastSeenAt" timestamptz(3) not null, constraint "workload_connection_record_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_workload_connection_record_bucket" on "workload_connection_record" ("bucketStart");`);
    this.addSql(`create index "IDX_workload_connection_record_destination" on "workload_connection_record" ("destinationAddress", "bucketStart");`);
    this.addSql(`alter table "workload_connection_record" add constraint "UQ_workload_connection_record_flow" unique ("workloadId", "destinationAddress", "destinationPort", "protocol", "bucketStart");`);

    this.addSql(`create table "workload_last_activity" ("workloadId" varchar not null, "lastActivityAt" timestamptz(3) not null, constraint "workload_last_activity_workloadId_pk" primary key ("workloadId"));`);
    this.addSql(`create index "IDX_workload_last_activity_time" on "workload_last_activity" ("lastActivityAt", "workloadId");`);

    this.addSql(`create table "workload_metric_sample" ("id" uuid not null default gen_random_uuid(), "workloadId" varchar not null, "container" varchar not null, "sampledAt" timestamptz(3) not null, "cpuUsageMicros" bigint not null, "memoryBytes" bigint not null, "memoryLimitBytes" bigint not null, "blockReadBytes" bigint not null, "blockWriteBytes" bigint not null, "networkRxBytes" bigint not null, "networkTxBytes" bigint not null, "pids" bigint not null, constraint "workload_metric_sample_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_workload_metric_sample_sampled_at" on "workload_metric_sample" ("sampledAt");`);
    this.addSql(`alter table "workload_metric_sample" add constraint "UQ_workload_metric_sample_container_time" unique ("workloadId", "container", "sampledAt");`);

    this.addSql(`create table "workload_observed_status" ("workloadId" varchar not null, "machineId" uuid not null, "assignmentGeneration" integer not null, "observedSpecGeneration" integer not null, "state" "workload_runtime_state_enum" not null, "errorReason" text null, "recoverable" boolean not null default false, "daemonVersion" varchar null, "forkDiskGib" integer not null default 0, "workloadReadyAt" timestamptz(3) null, "terminatedAt" timestamptz(3) null, "containers" jsonb not null default '[]', "observedAt" timestamptz(3) not null, "receivedAt" timestamptz(3) not null, constraint "workload_observed_status_workloadId_pk" primary key ("workloadId"));`);

    this.addSql(`create table "workload_placement" ("id" uuid not null default gen_random_uuid(), "workloadId" varchar not null, "machineId" uuid not null, "assignmentGeneration" integer not null, "fencingToken" uuid not null, "placementKind" varchar not null, "locality" varchar null, "restoreFromBackup" varchar null, "machineCountry" varchar(2) null, "placedAt" timestamptz(3) not null default now(), "releasedAt" timestamptz(3) null, "releaseReason" varchar null, constraint "workload_placement_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "UQ_workload_placement_network_fence" on "workload_placement" ("id", "workloadId", "machineId", "assignmentGeneration");`);
    this.addSql(`create index "IDX_workload_placement_workload_placed" on "workload_placement" ("workloadId", "placedAt");`);
    this.addSql(`create index "IDX_workload_placement_machine" on "workload_placement" ("machineId", "placedAt", "id");`);
    this.addSql(`create index "IDX_workload_placement_machine_active" on "workload_placement" ("machineId") where "releasedAt" is null;`);
    this.addSql(`create unique index "IDX_workload_placement_active" on "workload_placement" ("workloadId") where "releasedAt" is null;`);

    this.addSql(`create table "ssh_access" ("id" uuid not null default gen_random_uuid(), "sandboxId" varchar not null, "placementId" uuid not null, "userId" uuid not null, "credentialType" varchar not null, "credentialId" uuid not null, "tokenHash" text not null, "expiresAt" timestamptz(3) not null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "ssh_access_id_pk" primary key ("id"));`);
    this.addSql(`alter table "ssh_access" add constraint "UQ_ssh_access_token_hash" unique ("tokenHash");`);
    this.addSql(`alter table "ssh_access" add constraint "UQ_ssh_access_sandbox_user" unique ("sandboxId", "userId");`);

    this.addSql(`create table "secret_delivery_event" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "secretVersionId" uuid not null, "workloadId" varchar not null, "placementId" uuid not null, "machineSessionId" uuid not null, "specGeneration" integer not null, "machineId" uuid not null, "assignmentGeneration" integer not null, "environmentName" varchar(128) not null, "outcome" varchar not null, "createdAt" timestamptz(3) not null default now(), constraint "secret_delivery_event_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_secret_delivery_event_workload" on "secret_delivery_event" ("workloadId");`);
    this.addSql(`create index "IDX_secret_delivery_event_session" on "secret_delivery_event" ("machineSessionId");`);
    this.addSql(`create index "IDX_secret_delivery_event_organization_created" on "secret_delivery_event" ("organizationId", "createdAt");`);
    this.addSql(`create unique index "UQ_secret_delivery_attempt" on "secret_delivery_event" ("placementId", "specGeneration", "machineSessionId", "secretVersionId", "environmentName");`);

    this.addSql(`create table "placement_price" ("id" uuid not null default gen_random_uuid(), "workloadId" varchar not null, "placementId" uuid not null, "customerOrganizationId" uuid not null, "hostOrganizationId" uuid not null, "machineId" uuid not null, "priceCardId" uuid not null, "supplyVcpuHourMicroUsd" numeric(40,0) not null, "supplyMemoryGibHourMicroUsd" numeric(40,0) not null, "supplyGpuHourMicroUsd" numeric(40,0) not null, "supplyDiskGibMonthMicroUsd" numeric(40,0) not null, "priceVcpuHourMicroUsd" numeric(40,0) not null, "priceMemoryGibHourMicroUsd" numeric(40,0) not null, "priceGpuHourMicroUsd" numeric(40,0) not null, "priceDiskGibMonthMicroUsd" numeric(40,0) not null, "placementKind" varchar not null, "maxHourlyPriceMicroUsd" numeric(40,0) null, "cpu" integer not null, "cpuClass" varchar not null, "memoryGib" integer not null, "diskGib" integer not null, "gpu" integer not null, "wholeMachine" boolean not null default false, "interruptible" boolean not null default false, "startedAt" timestamptz(3) not null, "priceIncreaseAt" timestamptz(3) null, "priceIncreaseCardId" uuid null, "repriceAttempts" integer not null default 0, "repriceRetryAt" timestamptz(3) null, "endedAt" timestamptz(3) null, "endReason" varchar null, constraint "placement_price_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_placement_price_price_increase" on "placement_price" ("priceIncreaseAt") where "endedAt" is null and "priceIncreaseAt" is not null;`);
    this.addSql(`create index "IDX_placement_price_machine_open" on "placement_price" ("machineId") where "endedAt" is null;`);
    this.addSql(`create index "IDX_placement_price_workload" on "placement_price" ("workloadId");`);
    this.addSql(`create unique index "UQ_placement_price_open" on "placement_price" ("workloadId") where "endedAt" is null;`);

    this.addSql(`create table "workload_billable_usage" ("id" uuid not null default gen_random_uuid(), "usagePeriodId" uuid not null, "workloadId" varchar not null, "serviceId" uuid null, "environmentId" uuid null, "projectId" uuid null, "sandboxId" uuid null, "customerOrganizationId" uuid not null, "hostOrganizationId" uuid not null, "placementId" uuid not null, "machineId" uuid not null, "assignmentGeneration" integer not null, "startAt" timestamptz(3) not null, "endAt" timestamptz(3) not null, "durationMillis" numeric(30,0) not null, "cpu" numeric(20,6) not null, "memoryGiB" numeric(20,6) not null, "diskGiB" numeric(20,6) not null, "gpu" numeric(20,6) not null, "placementPriceId" uuid not null, "runningMillis" numeric(40,6) not null, "vcpuMillis" numeric(40,6) not null, "memoryGibMillis" numeric(40,6) not null, "gpuMillis" numeric(40,6) not null, "runningDiskGibMillis" numeric(40,6) not null, "stoppedDiskGibMillis" numeric(40,6) not null, "priceMicroUsd" numeric(40,0) not null, "supplyCostMicroUsd" numeric(40,0) not null, "computedRevision" char(40) not null, "evidenceStatus" varchar not null default 'pending', "corroboratedAt" timestamptz(3) null, "observedComputeMillis" numeric(30,0) not null default '0', "observedStorageMillis" numeric(30,0) not null default '0', "receiptCount" integer not null default 0, "reconciliationReason" varchar null, "reconciledAt" timestamptz(3) null, "reconcileAttempts" integer not null default 0, "nextReconcileAt" timestamptz(3) not null, "evidenceHeldAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "workload_billable_usage_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_workload_billable_usage_evidence" on "workload_billable_usage" ("evidenceStatus", "nextReconcileAt");`);
    this.addSql(`create index "IDX_workload_billable_usage_machine" on "workload_billable_usage" ("machineId", "endAt");`);
    this.addSql(`create index "IDX_workload_billable_usage_workload" on "workload_billable_usage" ("workloadId");`);
    this.addSql(`create index "IDX_workload_billable_usage_host" on "workload_billable_usage" ("hostOrganizationId", "endAt");`);
    this.addSql(`create index "IDX_workload_billable_usage_customer" on "workload_billable_usage" ("customerOrganizationId", "endAt");`);
    this.addSql(`create unique index "IDX_workload_billable_usage_period" on "workload_billable_usage" ("usagePeriodId");`);

    this.addSql(`create table "placement_billing_authorization" ("placementId" uuid not null, "workloadId" varchar not null, "assignmentGeneration" integer not null, "customerOrganizationId" uuid not null, "hostOrganizationId" uuid not null, "placementPriceId" uuid not null, "estimatedHourlyMicroUsd" numeric(40,0) not null, "createdBy" varchar not null, "createdAt" timestamptz(3) not null, "releasedAt" timestamptz(3) null, constraint "placement_billing_authorization_placementId_pk" primary key ("placementId"));`);
    this.addSql(`create index "IDX_placement_billing_authorization_host" on "placement_billing_authorization" ("hostOrganizationId", "releasedAt");`);
    this.addSql(`create index "IDX_placement_billing_authorization_customer" on "placement_billing_authorization" ("customerOrganizationId", "releasedAt");`);

    this.addSql(`create table "payment_channel_charge" ("id" uuid not null default gen_random_uuid(), "paymentChannelId" uuid not null, "kind" varchar not null, "placementPriceId" uuid null, "workloadId" varchar null, "volumeId" uuid null, "machineId" uuid null, "hostOrganizationId" uuid null, "hostAddress" varchar(42) null, "priceMicroUsd" numeric(40,0) not null, "supplyCostMicroUsd" numeric(40,0) not null, "collectedMicroUsd" numeric(40,0) not null, "writtenOffMicroUsd" numeric(40,0) not null, "postedMicroUsd" numeric(40,0) not null, "refundedMicroUsd" numeric(40,0) not null, "supplyReleasedMicroUsd" numeric(40,0) not null, "reclaimedMicroUsd" numeric(40,0) not null, "postingHeldReason" varchar null, "startedAt" timestamptz(3) not null, "endedAt" timestamptz(3) null, "settledAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "payment_channel_charge_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_payment_channel_charge_unsettled" on "payment_channel_charge" ("paymentChannelId") where "settledAt" is null;`);
    this.addSql(`create index "IDX_payment_channel_charge_uncovered" on "payment_channel_charge" ("paymentChannelId", "startedAt", "id") where "collectedMicroUsd" + "writtenOffMicroUsd" < "priceMicroUsd";`);
    this.addSql(`create index "IDX_payment_channel_charge_host" on "payment_channel_charge" ("hostOrganizationId", "startedAt");`);
    this.addSql(`create index "IDX_payment_channel_charge_host_unsettled" on "payment_channel_charge" ("hostAddress") where "settledAt" is null;`);
    this.addSql(`create index "IDX_payment_channel_charge_unposted" on "payment_channel_charge" ("hostAddress", "startedAt", "id") where "postedMicroUsd" < least("supplyCostMicroUsd", greatest("priceMicroUsd", 0) - "writtenOffMicroUsd" - "supplyReleasedMicroUsd");`);
    this.addSql(`create index "IDX_payment_channel_charge_postable" on "payment_channel_charge" ("hostAddress", "startedAt", "id") where "hostAddress" is not null and "postedMicroUsd" < least("supplyCostMicroUsd", "collectedMicroUsd" - "supplyReleasedMicroUsd");`);
    this.addSql(`create index "IDX_payment_channel_charge_workload" on "payment_channel_charge" ("workloadId", "createdAt");`);
    this.addSql(`create index "IDX_payment_channel_charge_channel" on "payment_channel_charge" ("paymentChannelId", "startedAt", "id");`);
    this.addSql(`create index "IDX_payment_channel_charge_volume" on "payment_channel_charge" ("volumeId", "startedAt");`);
    this.addSql(`alter table "payment_channel_charge" add constraint "UQ_payment_channel_charge_placement_price" unique ("placementPriceId");`);

    this.addSql(`create table "volume_usage_period" ("id" uuid not null default gen_random_uuid(), "volumeId" uuid not null, "serviceId" uuid null, "environmentId" uuid null, "projectId" uuid null, "customerOrganizationId" uuid not null, "hostOrganizationId" uuid not null, "machineId" uuid not null, "sizeGiB" integer not null, "priceCardId" uuid not null, "supplyDiskGibMonthMicroUsd" numeric(40,0) not null, "priceDiskGibMonthMicroUsd" numeric(40,0) not null, "paymentChannelChargeId" uuid not null, "startAt" timestamptz(3) not null, "endAt" timestamptz(3) null, "reconcileAttempts" integer not null default 0, "nextReconcileAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "volume_usage_period_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_volume_usage_period_machine" on "volume_usage_period" ("machineId", "volumeId", "endAt");`);
    this.addSql(`create index "IDX_volume_usage_period_charge" on "volume_usage_period" ("paymentChannelChargeId");`);
    this.addSql(`create index "IDX_volume_usage_period_reconcile" on "volume_usage_period" ("nextReconcileAt", "id") where "nextReconcileAt" is not null;`);
    this.addSql(`create index "IDX_volume_usage_period_customer_open" on "volume_usage_period" ("customerOrganizationId") where "endAt" is null;`);
    this.addSql(`create unique index "UQ_volume_usage_period_open" on "volume_usage_period" ("volumeId") where "endAt" is null;`);

    this.addSql(`create table "earnings_allocation" ("id" uuid not null default gen_random_uuid(), "postingItemId" uuid not null, "chargeId" uuid not null, "amountMicroUsd" numeric(40,0) not null, "createdAt" timestamptz(3) not null default now(), constraint "earnings_allocation_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_earnings_allocation_charge" on "earnings_allocation" ("chargeId");`);
    this.addSql(`create index "IDX_earnings_allocation_item" on "earnings_allocation" ("postingItemId");`);

    this.addSql(`create table "customer_refund_line" ("id" uuid not null default gen_random_uuid(), "customerRefundId" uuid not null, "chargeId" uuid not null, "hostOrganizationId" uuid null, "hostAddress" varchar(42) null, "amountMicroUsd" numeric(40,0) not null, "supplyReleasedMicroUsd" numeric(40,0) not null, "reclaimedMicroUsd" numeric(40,0) not null, "createdAt" timestamptz(3) not null default now(), constraint "customer_refund_line_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_customer_refund_line_charge" on "customer_refund_line" ("chargeId");`);
    this.addSql(`alter table "customer_refund_line" add constraint "UQ_customer_refund_line_charge" unique ("customerRefundId", "chargeId");`);

    this.addSql(`create table "billing_line_item" ("id" uuid not null default gen_random_uuid(), "sourceType" varchar not null, "sourceId" uuid not null, "computedRevision" char(40) not null, "customerOrganizationId" uuid not null, "beneficiaryKind" varchar not null, "beneficiaryReference" varchar not null, "hostOrganizationId" uuid null, "workloadId" varchar null, "placementId" uuid null, "machineId" uuid not null, "assignmentGeneration" integer null, "resourceSku" varchar not null, "periodStart" timestamptz(3) not null, "periodEnd" timestamptz(3) not null, "consumedQuantities" jsonb not null, "placementPriceId" uuid null, "quantities" jsonb null, "amountMicroUsd" numeric(40,0) not null, "supplyCostMicroUsd" numeric(40,0) not null, "taxCountry" char(2) null, "taxRateBasisPoints" integer null, "customerType" varchar null, "customerCountry" char(2) null, "evidenceStatus" varchar not null, "contentDigest" varchar(64) not null, "reconciliationReason" text null, "reconciledAt" timestamptz(3) null, "createdAt" timestamptz(3) not null default now(), constraint "billing_line_item_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_billing_line_tax_country" on "billing_line_item" ("taxCountry", "periodEnd") where "taxCountry" is not null;`);
    this.addSql(`create index "IDX_billing_line_host_state" on "billing_line_item" ("hostOrganizationId", "evidenceStatus");`);
    this.addSql(`create index "IDX_billing_line_machine_attestation" on "billing_line_item" ("machineId", "reconciledAt") where "evidenceStatus" = 'corroborated' and "sourceType" = 'workload_usage_period';`);
    this.addSql(`create index "IDX_billing_line_machine_pending" on "billing_line_item" ("machineId") where "evidenceStatus" = 'pending';`);
    this.addSql(`create index "IDX_billing_line_eligibility" on "billing_line_item" ("evidenceStatus", "periodEnd");`);
    this.addSql(`create index "IDX_billing_line_placement" on "billing_line_item" ("placementId", "placementPriceId", "evidenceStatus");`);
    this.addSql(`create index "IDX_billing_line_beneficiary" on "billing_line_item" ("beneficiaryKind", "beneficiaryReference", "periodEnd");`);
    this.addSql(`create index "IDX_billing_line_customer" on "billing_line_item" ("customerOrganizationId", "periodEnd");`);
    this.addSql(`create unique index "IDX_billing_line_source" on "billing_line_item" ("sourceType", "sourceId");`);

    this.addSql(`create table "billing_line_quarantine" ("lineItemId" uuid not null, "machineId" uuid not null, "failureCode" varchar(64) not null, "faultDomain" varchar(16) not null, "evidenceRoot" varchar(64) null, "computedRevision" char(40) not null, "quarantinedAt" timestamptz(3) not null, constraint "billing_line_quarantine_lineItemId_pk" primary key ("lineItemId"));`);
    this.addSql(`create index "IDX_billing_line_quarantine_machine" on "billing_line_quarantine" ("machineId", "quarantinedAt");`);

    this.addSql(`create table "billing_line_adjustment" ("id" uuid not null default gen_random_uuid(), "lineItemId" uuid not null, "kind" varchar not null, "amountMicroUsd" numeric(40,0) not null, "supplyCostMicroUsd" numeric(40,0) not null, "reasonCode" varchar not null, "explanation" text not null, "actorId" varchar not null, "evidenceDigest" varchar(64) not null, "computedRevision" char(40) not null, "createdAt" timestamptz(3) not null default now(), constraint "billing_line_adjustment_id_pk" primary key ("id"));`);
    this.addSql(`create unique index "IDX_billing_line_adjustment_evidence" on "billing_line_adjustment" ("evidenceDigest");`);
    this.addSql(`create index "IDX_billing_line_adjustment_line" on "billing_line_adjustment" ("lineItemId", "createdAt");`);

    this.addSql(`create table "billing_evidence_bundle" ("id" uuid not null default gen_random_uuid(), "lineItemId" uuid not null, "computedRevision" char(40) not null, "kind" varchar(16) not null, "root" char(64) not null, "payload" jsonb not null, "createdAt" timestamptz(3) not null default now(), constraint "billing_evidence_bundle_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_billing_evidence_bundle_created" on "billing_evidence_bundle" ("createdAt");`);
    this.addSql(`create unique index "UQ_billing_evidence_bundle_root" on "billing_evidence_bundle" (root);`);
    this.addSql(`create unique index "UQ_billing_evidence_bundle_line" on "billing_evidence_bundle" ("lineItemId");`);

    this.addSql(`create table "machine_usage_receipt" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "sessionId" uuid not null, "placementId" uuid not null, "workloadId" varchar not null, "assignmentGeneration" integer not null, "fencingToken" uuid not null, "generationId" uuid not null, "sequence" numeric(30,0) not null, "previousDigest" varchar(64) not null, "predecessorId" uuid null, "sampledAt" timestamptz(3) not null, "intervalStartAt" timestamptz(3) not null, "intervalStartState" varchar not null, "state" varchar not null, "runningMillis" numeric(30,0) not null, "internetEgressBytes" numeric(40,0) not null, "internetIngressBytes" numeric(40,0) not null, "hostEgressBytes" numeric(40,0) not null, "hostIngressBytes" numeric(40,0) not null, "tapEgressBytes" numeric(40,0) not null, "tapIngressBytes" numeric(40,0) not null, "acceptedInternetEgressDeltaBytes" numeric(40,0) not null, "acceptedInternetIngressDeltaBytes" numeric(40,0) not null, "clampedInternetEgressBytes" numeric(40,0) not null, "clampedInternetIngressBytes" numeric(40,0) not null, "hostEgressDeltaBytes" numeric(40,0) not null, "hostIngressDeltaBytes" numeric(40,0) not null, "cpu" integer not null, "memoryGiB" integer not null, "diskGiB" integer not null, "gpu" integer not null, "acceptedComputeDeltaMillis" numeric(30,0) not null, "acceptedStorageDeltaMillis" numeric(30,0) not null, "payloadDigest" varchar(64) not null, "signature" varchar(128) not null, "signerPublicKey" text not null, "envelope" jsonb not null, "receivedAt" timestamptz(3) not null default now(), constraint "machine_usage_receipt_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_usage_receipt_predecessor" on "machine_usage_receipt" ("predecessorId", "placementId");`);
    this.addSql(`create index "IDX_machine_usage_receipt_session" on "machine_usage_receipt" ("sessionId");`);
    this.addSql(`create index "IDX_machine_usage_receipt_machine_received" on "machine_usage_receipt" ("machineId", "receivedAt");`);
    this.addSql(`create index "IDX_machine_usage_receipt_workload_time" on "machine_usage_receipt" ("workloadId", "sampledAt");`);
    this.addSql(`create index "IDX_machine_usage_receipt_placement_time" on "machine_usage_receipt" ("placementId", "sampledAt");`);
    this.addSql(`create unique index "IDX_machine_usage_receipt_chain" on "machine_usage_receipt" ("placementId", "generationId", "previousDigest");`);
    this.addSql(`create unique index "IDX_machine_usage_receipt_sequence" on "machine_usage_receipt" ("machineId", "placementId", "generationId", "sequence");`);
    this.addSql(`create unique index "IDX_machine_usage_receipt_digest" on "machine_usage_receipt" ("payloadDigest");`);

    this.addSql(`create table "machine_reliability_event" ("id" uuid not null default gen_random_uuid(), "machineId" uuid not null, "placementId" uuid null, "workloadId" varchar null, "jobId" uuid null, "jobAttempt" integer null, "specGeneration" integer null, "machineSessionId" uuid null, "assignmentGeneration" integer null, "workloadFingerprint" varchar(71) null, "eventKind" varchar(64) not null, "source" varchar(16) not null, "customerOrganizationId" uuid null, "phase" varchar(32) not null, "outcome" varchar(16) not null, "severity" varchar(16) not null, "reasonCode" varchar(96) not null, "faultDomain" varchar(32) not null, "deduplicationKey" varchar(255) not null, "evidenceDigest" varchar(64) not null, "evidence" jsonb not null default '{}', "observedAt" timestamptz(3) not null, constraint "machine_reliability_event_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_machine_reliability_event_workload" on "machine_reliability_event" ("workloadId") where "workloadId" is not null;`);
    this.addSql(`create index "IDX_machine_reliability_event_job" on "machine_reliability_event" ("jobId") where "jobId" is not null;`);
    this.addSql(`create index "IDX_machine_reliability_event_observed" on "machine_reliability_event" ("observedAt");`);
    this.addSql(`create index "IDX_machine_reliability_event_machine_workload" on "machine_reliability_event" ("machineId", "workloadFingerprint", "observedAt") include ("outcome");`);
    this.addSql(`create index "IDX_machine_reliability_event_placement_outcome" on "machine_reliability_event" ("placementId", "outcome", "observedAt");`);
    this.addSql(`create index "IDX_machine_reliability_event_machine_observed" on "machine_reliability_event" ("machineId", "observedAt", "id") include ("outcome", "source", "workloadFingerprint", "customerOrganizationId", "placementId");`);
    this.addSql(`create unique index "UQ_machine_reliability_event_deduplication" on "machine_reliability_event" ("deduplicationKey");`);

    this.addSql(`create table "exposure_backend" ("id" uuid not null default gen_random_uuid(), "exposureId" uuid not null, "workloadId" varchar not null, "machineId" uuid not null, "assignmentGeneration" integer not null, "placementId" uuid not null, "edgeId" uuid not null, "bindingId" uuid not null, "exposureGeneration" integer not null, "placementFencingTokenHash" char(64) not null, "machineSessionGeneration" integer not null, "bindingRevision" integer not null, "bindingDigest" char(64) not null, "targetRevision" integer not null default 1, "targetDigest" char(64) not null, "protocol" varchar not null, "targetPort" integer not null, "publicHost" varchar(253) not null, "publicPort" integer null, "state" varchar not null default 'pending', "leaseExpiresAt" timestamptz(3) not null, "edgeAcknowledgedAt" timestamptz(3) null, "machineAcknowledgedAt" timestamptz(3) null, "cutoverStartedAt" timestamptz(3) null, "cutoverVerifiedAt" timestamptz(3) null, "activatedAt" timestamptz(3) null, "drainingAt" timestamptz(3) null, "drainDeadline" timestamptz(3) null, "releasedAt" timestamptz(3) null, "failureReason" varchar(1000) null, "createdAt" timestamptz(3) not null default now(), "updatedAt" timestamptz(3) not null default now(), constraint "exposure_backend_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_exposure_backend_edge_live_lease" on "exposure_backend" ("edgeId", "leaseExpiresAt") where "state" in ('pending', 'active', 'draining');`);
    this.addSql(`create index "IDX_exposure_backend_lease" on "exposure_backend" ("state", "leaseExpiresAt");`);
    this.addSql(`create index "IDX_exposure_backend_placement_state" on "exposure_backend" ("placementId", "state");`);
    this.addSql(`create index "IDX_exposure_backend_exposure" on "exposure_backend" ("exposureId");`);
    this.addSql(`create unique index "UQ_exposure_backend_live_listener" on "exposure_backend" ("edgeId", "protocol", "publicPort") where "publicPort" is not null and "state" in ('pending', 'active', 'draining');`);
    this.addSql(`create unique index "UQ_exposure_backend_live_edge" on "exposure_backend" ("exposureId", "edgeId") where "state" in ('pending', 'active', 'draining');`);

    this.addSql(`create table "early_session_failure" ("id" uuid not null default gen_random_uuid(), "placementId" uuid not null, "workloadId" varchar not null, "assignmentGeneration" integer not null, "machineId" uuid not null, "customerOrganizationId" uuid not null, "sessionStartedAt" timestamptz(3) not null, "lastHealthyAt" timestamptz(3) not null, "detectedAt" timestamptz(3) not null default now(), constraint "early_session_failure_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_early_session_failure_machine" on "early_session_failure" ("machineId", "detectedAt");`);
    this.addSql(`alter table "early_session_failure" add constraint "UQ_early_session_failure_session" unique ("placementId", "assignmentGeneration", "sessionStartedAt");`);

    this.addSql(`create table "workload_secret_binding" ("id" uuid not null default gen_random_uuid(), "organizationId" uuid not null, "workloadId" varchar not null, "environmentName" varchar(128) not null, "secretId" uuid not null, "secretVersion" integer not null, "secretVersionId" uuid not null, "createdByPrincipalType" varchar not null, "createdByPrincipalId" varchar not null, "createdAt" timestamptz(3) not null default now(), constraint "workload_secret_binding_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_workload_secret_binding_secret" on "workload_secret_binding" ("secretId", "secretVersion");`);
    this.addSql(`create unique index "UQ_workload_secret_binding_environment" on "workload_secret_binding" ("workloadId", "environmentName");`);

    this.addSql(`create table "workload_secret_binding_set" ("workloadId" varchar not null, "organizationId" uuid not null, "resourceVersion" integer not null default 1, "updatedAt" timestamptz(3) not null default now(), constraint "workload_secret_binding_set_workloadId_pk" primary key ("workloadId"));`);
    this.addSql(`create index "IDX_workload_secret_binding_set_organization" on "workload_secret_binding_set" ("organizationId");`);

    this.addSql(`create table "workload_usage_periods" ("id" uuid not null default gen_random_uuid(), "workloadId" varchar not null, "serviceId" uuid null, "environmentId" uuid null, "projectId" uuid null, "sandboxId" uuid null, "customerOrganizationId" uuid not null, "hostOrganizationId" uuid not null, "placementId" uuid not null, "machineId" uuid not null, "assignmentGeneration" integer not null, "placementPriceId" uuid not null, "mode" varchar not null, "startAt" timestamptz(3) not null, "endAt" timestamptz(3) null, "cpu" double precision not null, "gpu" double precision not null, "gpu_type" varchar null, "mem" double precision not null, "disk" double precision not null, "minimumMillis" integer not null default 0, "runningSince" timestamptz(3) null, constraint "workload_usage_periods_id_pk" primary key ("id"));`);
    this.addSql(`create index "IDX_workload_usage_periods_host_open" on "workload_usage_periods" ("hostOrganizationId") where "endAt" is null;`);
    this.addSql(`create index "IDX_workload_usage_periods_customer_open" on "workload_usage_periods" ("customerOrganizationId") where "endAt" is null;`);
    this.addSql(`create unique index "UQ_workload_usage_periods_open" on "workload_usage_periods" ("workloadId") where "endAt" is null;`);

    this.addSql(`alter table "abuse_hostname" add constraint "CHK_abuse_hostname_kind" check ("kind" in ('preview', 'port'));`);

    this.addSql(`alter table "account_closure" add constraint "CHK_account_closure_forfeit" check (("forfeitMicroUsd" is null) = ("forfeitAcceptedAt" is null) and ("forfeitMicroUsd" is null or "forfeitMicroUsd" > 0));`);
    this.addSql(`alter table "account_closure" add constraint "CHK_account_closure_deleting" check (("deletingAt" is null) = ("deletionAttemptId" is null) and ("deletingAt" is not null or ("email" is null and "forfeitMicroUsd" is null)));`);
    this.addSql(`alter table "account_closure" add constraint "CHK_account_closure_scheduled" check (("scheduledAt" is null) = ("destinationAddress" is null) and ("scheduledAt" is null) = ("expiresAt" is null));`);
    this.addSql(`alter table "account_closure" add constraint "CHK_account_closure_contract_ended" check (("contractEndedAt" is null) = ("exportUntil" is null));`);
    this.addSql(`alter table "account_closure" add constraint "CHK_account_closure_reason" check ("contractEndedAt" is not null or "scheduledAt" is not null or "deletingAt" is not null);`);

    this.addSql(`alter table "api_idempotency_record" add constraint "CHK_api_idempotency_state" check (state in ('completed', 'failed_terminal'));`);
    this.addSql(`alter table "api_idempotency_record" add constraint "CHK_api_idempotency_principal_type" check ("principalType" in ('human'));`);
    this.addSql(`alter table "api_idempotency_record" add constraint "CHK_api_idempotency_terminal_problem" check (state <> 'failed_terminal' or ("terminalProblem" is not null and "completedAt" is not null));`);
    this.addSql(`alter table "api_idempotency_record" add constraint "CHK_api_idempotency_completed_response" check (state <> 'completed' or ("responseStatus" is not null and "completedAt" is not null));`);
    this.addSql(`alter table "api_idempotency_record" add constraint "CHK_api_idempotency_response_storage" check (not ("responseBody" is not null and "sensitiveResponseEnvelope" is not null));`);

    this.addSql(`alter table "audit_log" add constraint "CHK_audit_log_credential_type" check ("credentialType" in ('session', 'api_key', 'machine_dpop', 'system'));`);
    this.addSql(`alter table "audit_log" add constraint "CHK_audit_log_actor_type" check ("actorType" in ('human', 'machine', 'edge', 'system'));`);
    this.addSql(`create or replace function "audit_log_audit_log_immutable_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' then
			if current_setting('snapflow.personal_data_retention', true) = 'on' then
				return OLD; 			end if; 			raise exception 'Audit logs are deleted by the retention purge only.'
				using errcode = 'integrity_constraint_violation'; 		end if; 		if OLD."statusCode" is null then
			return NEW; 		end if; 		if current_setting('snapflow.personal_data_retention', true) = 'on'
			and to_jsonb(NEW) - array['actorEmail', 'actorDisplayName', 'ipAddress', 'userAgent'] = to_jsonb(OLD) - array['actorEmail', 'actorDisplayName', 'ipAddress', 'userAgent'] then
			return NEW; 		end if; 		raise exception 'Finalized audit logs are immutable.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "audit_log_immutable" BEFORE UPDATE OR DELETE on "audit_log" for each ROW execute function "audit_log_audit_log_immutable_fn"();`);

    this.addSql(`alter table "billing_ledger_account" add constraint "CHK_billing_ledger_account_code" check ("accountCode" in ('escrow_customer_free', 'escrow_customer_pending', 'receivable_uncollected', 'revenue', 'consumption_tax_payable', 'refunds', 'bad_debt', 'supplier_cost', 'supplier_accrued', 'supplier_posted', 'payouts_pool', 'treasury_wallet', 'blocked_property_payable', 'blocked_property_wallet', 'platform_qualification_expense'));`);
    this.addSql(`alter table "billing_ledger_account" add constraint "CHK_billing_ledger_account_owner" check ("ownerKind" in ('organization', 'platform'));`);
    this.addSql(`alter table "billing_ledger_account" add constraint "CHK_billing_ledger_account_currency" check ("currency" in ('USD'));`);
    this.addSql(`create or replace function "billing_ledger_account_billing_ledger_immutable_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' and current_setting('snapflow.financial_retention', true) = 'on' then
			return OLD; 		end if; 		raise exception 'Posted billing ledger records are immutable.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "billing_ledger_immutable" BEFORE UPDATE OR DELETE on "billing_ledger_account" for each ROW execute function "billing_ledger_account_billing_ledger_immutable_fn"();`);

    this.addSql(`create or replace function "billing_ledger_balance_guard_fn"() returns trigger as \$\$declare
	ledger_transaction_id uuid; 	entry_count bigint; 	debit_total numeric; 	credit_total numeric; begin
	if TG_TABLE_NAME = 'billing_ledger_transaction' then
		ledger_transaction_id := NEW.id; 	else
		ledger_transaction_id := NEW."transactionId"; 	end if; 	select count(*),
		coalesce(sum(entry.amount) filter (where entry.side = 'debit'), 0),
		coalesce(sum(entry.amount) filter (where entry.side = 'credit'), 0)
	into entry_count, debit_total, credit_total
	from "billing_ledger_entry" entry
	where entry."transactionId" = ledger_transaction_id; 	if entry_count < 2 or debit_total <> credit_total then
		raise exception 'Billing ledger transaction % is incomplete or unbalanced.', ledger_transaction_id
			using errcode = 'check_violation'; 	end if; 	return null; end; \$\$ language plpgsql;`);
    this.addSql(`create constraint trigger "billing_ledger_transaction_balanced" after insert on "billing_ledger_transaction"
	deferrable initially deferred for each row execute function "billing_ledger_balance_guard_fn"();`);
    this.addSql(`create or replace function "billing_ledger_transaction_billing_ledger_immutable_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' and current_setting('snapflow.financial_retention', true) = 'on' then
			return OLD; 		end if; 		raise exception 'Posted billing ledger records are immutable.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "billing_ledger_immutable" BEFORE UPDATE OR DELETE on "billing_ledger_transaction" for each ROW execute function "billing_ledger_transaction_billing_ledger_immutable_fn"();`);

    this.addSql(`alter table "billing_ledger_entry" add constraint "FK_billing_ledger_entry_transaction" foreign key ("transactionId") references "billing_ledger_transaction" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "billing_ledger_entry" add constraint "FK_billing_ledger_entry_account" foreign key ("accountId") references "billing_ledger_account" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "billing_ledger_entry" add constraint "CHK_billing_ledger_entry_amount" check (amount > 0);`);
    this.addSql(`alter table "billing_ledger_entry" add constraint "CHK_billing_ledger_entry_side" check ("side" in ('debit', 'credit'));`);
    this.addSql(`alter table "billing_ledger_entry" add constraint "CHK_billing_ledger_entry_number" check ("entryNumber" >= 0);`);
    this.addSql(`create or replace function "billing_ledger_balance_guard_fn"() returns trigger as \$\$declare
	ledger_transaction_id uuid; 	entry_count bigint; 	debit_total numeric; 	credit_total numeric; begin
	if TG_TABLE_NAME = 'billing_ledger_transaction' then
		ledger_transaction_id := NEW.id; 	else
		ledger_transaction_id := NEW."transactionId"; 	end if; 	select count(*),
		coalesce(sum(entry.amount) filter (where entry.side = 'debit'), 0),
		coalesce(sum(entry.amount) filter (where entry.side = 'credit'), 0)
	into entry_count, debit_total, credit_total
	from "billing_ledger_entry" entry
	where entry."transactionId" = ledger_transaction_id; 	if entry_count < 2 or debit_total <> credit_total then
		raise exception 'Billing ledger transaction % is incomplete or unbalanced.', ledger_transaction_id
			using errcode = 'check_violation'; 	end if; 	return null; end; \$\$ language plpgsql;`);
    this.addSql(`create constraint trigger "billing_ledger_entry_balanced" after insert on "billing_ledger_entry"
	deferrable initially deferred for each row execute function "billing_ledger_balance_guard_fn"();`);
    this.addSql(`create or replace function "billing_ledger_entry_billing_ledger_immutable_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' and current_setting('snapflow.financial_retention', true) = 'on' then
			return OLD; 		end if; 		raise exception 'Posted billing ledger records are immutable.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "billing_ledger_immutable" BEFORE UPDATE OR DELETE on "billing_ledger_entry" for each ROW execute function "billing_ledger_entry_billing_ledger_immutable_fn"();`);

    this.addSql(`alter table "collection_run" add constraint "CHK_collection_run_amounts" check ("claimedMicroUsd" >= 0 and "channelCount" >= 0);`);
    this.addSql(`alter table "collection_run" add constraint "CHK_collection_run_status" check ("status" in ('running', 'claimed', 'posted', 'failed'));`);

    this.addSql(`alter table "control_plane_liveness" add constraint "CHK_control_plane_liveness_order" check ("lastSeenAt" >= "startedAt");`);

    this.addSql(`alter table "network_edge" add constraint "CHK_network_edge_supported_protocols" check (cardinality("supportedProtocols") > 0 AND "supportedProtocols" <@ ARRAY['http', 'tcp', 'udp']::text[]);`);
    this.addSql(`alter table "network_edge" add constraint "CHK_network_edge_status" check ("status" IN ('enrolling', 'active', 'draining', 'disabled'));`);
    this.addSql(`alter table "network_edge" add constraint "CHK_network_edge_route_publication" check (("routeTablePublishedVersion" is null) = ("routeTablePublishedDigest" is null));`);
    this.addSql(`alter table "network_edge" add constraint "CHK_network_edge_usage_epoch" check ("usageEpoch" >= 0);`);
    this.addSql(`alter table "network_edge" add constraint "CHK_network_edge_session_generation" check ("sessionGeneration" >= 0);`);
    this.addSql(`alter table "network_edge" add constraint "CHK_network_edge_credential_generation" check ("credentialGeneration" > 0);`);

    this.addSql(`alter table "network_edge_session" add constraint "FK_network_edge_session_edge" foreign key ("edgeId") references "network_edge" ("id") on delete cascade;`);
    this.addSql(`alter table "network_edge_session" add constraint "CHK_network_edge_session_replacement_grace" check ("replacementGraceExpiresAt" is null or "replacementGraceExpiresAt" <= "expiresAt");`);
    this.addSql(`alter table "network_edge_session" add constraint "CHK_network_edge_session_generation" check ("generation" > 0);`);

    this.addSql(`alter table "edge_usage_checkpoint" add constraint "FK_edge_usage_checkpoint_edge" foreign key ("edgeId") references "network_edge" ("id") on delete restrict;`);
    this.addSql(`alter table "edge_usage_checkpoint" add constraint "CHK_edge_usage_checkpoint_interval" check ("intervalEndedAt" > "intervalStartedAt");`);
    this.addSql(`alter table "edge_usage_checkpoint" add constraint "CHK_edge_usage_checkpoint_session_generation" check ("edgeSessionGeneration" > 0);`);
    this.addSql(`alter table "edge_usage_checkpoint" add constraint "CHK_edge_usage_checkpoint_usage_epoch" check ("usageEpoch" > 0);`);
    this.addSql(`alter table "edge_usage_checkpoint" add constraint "CHK_edge_usage_checkpoint_sequence" check ("sequence" > 0);`);

    this.addSql(`alter table "escrow_account" add constraint "CHK_escrow_account_suspension" check (("suspensionEndsAt" is null) = ("suspensionReason" is null) and ("suspensionReason" is null or "suspensionReason" in ('fraud', 'unauthorized_use')) and ("suspensionEndsAt" is null or "suspensionUsed"));`);
    this.addSql(`alter table "escrow_account" add constraint "CHK_escrow_account_amounts" check ("freeMicroUsd" >= 0 and "pendingMicroUsd" >= 0);`);

    this.addSql(`alter table "escrow_auto_sweep" add constraint "CHK_escrow_auto_sweep_amounts" check ("reserveMicroUsd" >= 0 and "minAmountMicroUsd" > 0 and "maxRelayFeeMicroUsd" >= 0);`);

    this.addSql(`alter table "escrow_auto_top_up" add constraint "CHK_escrow_auto_top_up_amounts" check ("amountMicroUsd" > 0 and "maxRelayFeeMicroUsd" >= 0 and "minIntervalSeconds" > 0);`);

    this.addSql(`alter table "legal_acceptance" add constraint "CHK_legal_acceptance_method" check ("method" in ('first_use_gate', 'update_gate', 'host_listing', 'first_funding', 'staff_recorded', 'imported', 'auto_top_up_setup', 'termination_function'));`);
    this.addSql(`alter table "legal_acceptance" add constraint "CHK_legal_acceptance_kind" check ("kind" in ('terms', 'host_terms', 'dpa', 'immediate_performance_request', 'arbitration_opt_out', 'auto_top_up_consent', 'contract_withdrawal', 'contract_cancellation'));`);
    this.addSql(`create or replace function "legal_acceptance_legal_acceptance_immutable_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' and current_setting('snapflow.personal_data_retention', true) = 'on' then
			return OLD; 		end if; 		raise exception 'Legal acceptance records are immutable.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "legal_acceptance_immutable" BEFORE UPDATE OR DELETE on "legal_acceptance" for each ROW execute function "legal_acceptance_legal_acceptance_immutable_fn"();`);

    this.addSql(`alter table "log_chunk" add constraint "CHK_log_chunk_range" check ("seqFrom" > 0 and "seqTo" >= "seqFrom" and "lastAt" >= "firstAt");`);
    this.addSql(`alter table "log_chunk" add constraint "CHK_log_chunk_stream" check ("stream" in ('stdout', 'stderr', 'system'));`);
    this.addSql(`alter table "log_chunk" add constraint "CHK_log_chunk_source_kind" check ("sourceKind" in ('workload', 'build', 'deployment'));`);

    this.addSql(`alter table "log_reservation" add constraint "CHK_log_reservation_bytes" check ("bytes" >= 0);`);

    this.addSql(`alter table "machine_workload_outcome" add constraint "CHK_machine_workload_outcome_subject" check ("subjectKind" in ('workload', 'customer'));`);
    this.addSql(`alter table "machine_workload_outcome" add constraint "CHK_machine_workload_outcome_class" check ("outcomeClass" in ('success', 'failure'));`);

    this.addSql(`alter table "managed_hostname" add constraint "CHK_managed_hostname_kind" check ("kind" in ('dns_record', 'custom_hostname'));`);

    this.addSql(`alter table "realtime_outbox_event" add constraint "CHK_realtime_outbox_event_status" check (status in ('pending', 'processing', 'published', 'failed'));`);

    this.addSql(`alter table "sanctioned_party" add constraint "CHK_sanctioned_party_kind" check ("kind" in ('individual', 'entity', 'vessel', 'aircraft', 'other'));`);
    this.addSql(`alter table "sanctioned_party" add constraint "CHK_sanctioned_party_source" check ("source" in ('ofac_sdn', 'ofac_consolidated', 'eu', 'uk', 'un'));`);

    this.addSql(`alter table "sanctioned_address" add constraint "FK_sanctioned_address_party" foreign key ("partyId") references "sanctioned_party" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "sanctioned_address" add constraint "CHK_sanctioned_address_source" check ("source" in ('ofac_sdn', 'ofac_consolidated', 'eu', 'uk', 'un'));`);
    this.addSql(`alter table "sanctioned_address" add constraint "CHK_sanctioned_address_lowercase" check ("address" = lower("address"));`);

    this.addSql(`alter table "sanctions_list_source" add constraint "CHK_sanctions_list_source_held" check (("heldVersion" is null) = ("heldReason" is null) and ("heldVersion" is null) = ("heldAt" is null) and ("heldVersion" is null) = ("heldDigest" is null));`);
    this.addSql(`alter table "sanctions_list_source" add constraint "CHK_sanctions_list_source_source" check ("source" in ('ofac_sdn', 'ofac_consolidated', 'eu', 'uk', 'un'));`);

    this.addSql(`alter table "settings" add constraint "CHK_settings_version" check ("resourceVersion" > 0);`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_signup_mode" check ("signupMode" in ('open', 'waitlist', 'closed'));`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_draining_mode" check ("drainingMode" in ('migrate', 'archive'));`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_abuse_enforcement_mode" check ("abuseEnforcementMode" in ('observe', 'enforce'));`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_positive" check ("storageCapGibDefault" >= 1);`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_non_negative" check ("maxCpuPerWorkload" >= 0 and "maxMemoryPerWorkload" >= 0 and "maxDiskPerWorkload" >= 0 and "listingMinimumDownlinkMbps" >= 0 and "listingMinimumUplinkMbps" >= 0 and "listingMinimumDiskRandomReadIops" >= 0 and "listingMinimumDiskSequentialMibps" >= 0 and "hostPayoutMinimumCents" >= 0 and "platformFeeBasisPoints" >= 0 and "gpuPlatformFeeBasisPoints" >= 0 and "minimumDepositCents" >= 0 and "storageMicroUsdPerGibMonth" >= 0);`);
    this.addSql(`alter table "settings" add constraint "CHK_settings_singleton" check ("id" = 1);`);

    this.addSql(`alter table "twoFactor" add constraint "two_factor_user_id_fk" foreign key ("userId") references "user" ("id") on delete cascade;`);

    this.addSql(`alter table "template_bookmark" add constraint "FK_template_bookmark_user" foreign key ("userId") references "user" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "settlement_alert" add constraint "FK_settlement_alert_acknowledged_by" foreign key ("acknowledgedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "settlement_alert" add constraint "CHK_settlement_alert_occurrences" check ("occurrences" >= 1 and "lastRaisedAt" >= "raisedAt");`);
    this.addSql(`alter table "settlement_alert" add constraint "CHK_settlement_alert_closed_once" check (("acknowledgedAt" is null or "clearedAt" is null) and ("acknowledgedAt" is not null or ("acknowledgedByUserId" is null and "acknowledgementNote" is null)));`);
    this.addSql(`alter table "settlement_alert" add constraint "CHK_settlement_alert_kind" check ("kind" in ('billing-evidence-held', 'billing-evidence-missing', 'chain-identity-mismatch', 'collection-deadline-missed', 'collection-failed', 'custody-check-failed', 'earnings-reduction-short', 'escrow-indexer-failing', 'escrow-indexer-lagging', 'escrow-insolvent', 'host-funds-short', 'ledger-drift', 'machine-erased-unconfirmed', 'ofac-report-due', 'payout-change-unapproved', 'payouts-insolvent', 'posting-failed', 'posting-limit-reached', 'reconciliation-failed', 'refund-awaiting-sanctioned', 'refund-paid-after-cancel', 'refund-payment-unmatched', 'refunds-due', 'relayer-balance-low', 'relayer-fee-cap-reached', 'relayer-rotated-transaction-stuck', 'relayer-transaction-stalled', 'sanctions-appeal', 'sanctions-delisted', 'sanctions-deposits-denied', 'sanctions-enforcement-failed', 'sanctions-list-held', 'sanctions-list-stale', 'sanctions-match', 'sanctions-rescreen-failed', 'sanctions-review-overdue', 'uncollected-write-off'));`);

    this.addSql(`alter table "session" add constraint "session_user_id_fk" foreign key ("userId") references "user" ("id") on delete cascade;`);

    this.addSql(`alter table "passkey" add constraint "passkey_user_id_fk" foreign key ("userId") references "user" ("id") on delete cascade;`);

    this.addSql(`alter table "organization" add constraint "organization_createdBy_fk" foreign key ("createdBy") references "user" ("id") on delete set null;`);
    this.addSql(`alter table "organization" add constraint "organization_egressTierOverrideSetBy_fk" foreign key ("egressTierOverrideSetBy") references "user" ("id") on delete set null;`);
    this.addSql(`alter table "organization" add constraint "CHK_organization_egress_tier_override" check ("egressTierOverride" is null or "egressTierOverride" in ('new', 'trusted', 'verified'));`);

    this.addSql(`alter table "team_wallet" add constraint "FK_team_wallet_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "team_wallet" add constraint "FK_team_wallet_created_by_user" foreign key ("createdByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "team_wallet" add constraint "CHK_team_wallet_recovery_owner_kind" check ("recoveryOwnerKind" is null or "recoveryOwnerKind" in ('phrase', 'wallet'));`);
    this.addSql(`alter table "team_wallet" add constraint "CHK_team_wallet_recovery_status" check ("recoveryStatus" in ('none', 'pending', 'active'));`);

    this.addSql(`alter table "team_wallet_owner" add constraint "FK_team_wallet_owner_team_wallet" foreign key ("teamWalletId") references "team_wallet" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "team_wallet_owner" add constraint "FK_team_wallet_owner_user" foreign key ("userId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "team_wallet_owner" add constraint "FK_team_wallet_owner_passkey" foreign key ("passkeyId") references "passkey" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "team_wallet_owner" add constraint "FK_team_wallet_owner_requested_by_user" foreign key ("requestedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "team_wallet_owner" add constraint "CHK_team_wallet_owner_status" check ("status" in ('pending_add', 'active', 'pending_removal', 'removed'));`);

    this.addSql(`alter table "tag" add constraint "FK_tag_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "support_access_grant" add constraint "FK_support_access_grant_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "support_access_grant" add constraint "FK_support_access_grant_grantedBy" foreign key ("grantedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "support_access_grant" add constraint "FK_support_access_grant_requestedBy" foreign key ("requestedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "support_access_grant" add constraint "FK_support_access_grant_approvedBy" foreign key ("approvedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "support_access_grant" add constraint "FK_support_access_grant_revokedBy" foreign key ("revokedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "support_access_grant" add constraint "CHK_support_access_grant_kind_actors" check (("kind" = 'customer' and "requestedBy" is null and "notifyAfter" is null) or ("kind" = 'emergency' and "grantedBy" is null and "notifyAfter" is not null));`);
    this.addSql(`alter table "support_access_grant" add constraint "CHK_support_access_grant_kind" check ("kind" in ('customer', 'emergency'));`);

    this.addSql(`alter table "storage_charge" add constraint "FK_storage_charge_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "storage_charge" add constraint "CHK_storage_charge_customer" check (("customerType" is null) = ("customerCountry" is null) and "customerType" in ('consumer', 'business'));`);
    this.addSql(`alter table "storage_charge" add constraint "CHK_storage_charge_tax" check (("taxCountry" is null) = ("taxRateBasisPoints" is null) and "taxRateBasisPoints" >= 0);`);
    this.addSql(`alter table "storage_charge" add constraint "CHK_storage_charge_amounts" check ("storedBytes" >= 0 and "amountMicroUsd" >= 0 and "owedMicroUsd" >= 0 and ("amountMicroUsd" = 0 or "owedMicroUsd" = 0));`);

    this.addSql(`alter table "ssh_known_host" add constraint "FK_ssh_known_host_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);

    this.addSql(`alter table "ssh_key" add constraint "FK_ssh_key_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "ssh_key" add constraint "CHK_ssh_key_type" check ("type" in ('ed25519', 'ecdsa', 'rsa'));`);

    this.addSql(`alter table "snapshot" add constraint "FK_snapshot_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "snapshot" add constraint "snapshot_buildInfoSnapshotRef_fk" foreign key ("buildInfoSnapshotRef") references "build_info" ("snapshotRef") on update no action on delete no action;`);
    this.addSql(`alter table "snapshot" add constraint "CHK_snapshot_size_non_negative" check (size >= 0);`);

    this.addSql(`alter table "settlement_event" add constraint "FK_settlement_event_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "settlement_event" add constraint "FK_settlement_event_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "settlement_event" add constraint "CHK_settlement_event_contract" check ("contract" in ('escrow', 'router', 'payouts'));`);
    this.addSql(`alter table "settlement_event" add constraint "CHK_settlement_event_kind" check ("kind" in ('AccountSuspended', 'AutoSweepDisabled', 'AutoSweepSet', 'AutoTopUpDisabled', 'AutoTopUpExecuted', 'AutoTopUpSet', 'ClaimLimitsSet', 'ClaimResult', 'Claimed', 'ClaimsFreezeRearmed', 'ClaimsFrozen', 'Collected', 'DepositCapsSet', 'Deposited', 'DepositsAllowed', 'DepositsDenied', 'EIP712DomainChanged', 'EarningsPosted', 'EarningsReduced', 'HostWithdrawn', 'MarginWithdrawn', 'Paused', 'PayoutAddressSet', 'PayoutChangeCancelled', 'PayoutChangeScheduled', 'PostingLimitSet', 'PostingRecorded', 'RelayFeePaid', 'RoleAdminChanged', 'RoleGranted', 'RoleRevoked', 'RoutedDeposit', 'SignerAuthorized', 'SignerLimitLowerScheduled', 'SignerLimitRaised', 'SignerRevoked', 'SignerThawed', 'SurplusRecovered', 'SuspensionLifted', 'Swept', 'TreasurySet', 'Unpaused', 'WithdrawalCancelled', 'WithdrawalRequested', 'Withdrawn'));`);

    this.addSql(`alter table "secret" add constraint "FK_secret_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "secret" add constraint "CHK_secret_principal_type" check ("createdByPrincipalType" in ('human'));`);
    this.addSql(`alter table "secret" add constraint "CHK_secret_resource_version" check ("resourceVersion" > 0);`);
    this.addSql(`alter table "secret" add constraint "CHK_secret_current_version" check ("currentVersion" > 0);`);

    this.addSql(`alter table "secret_version" add constraint "FK_secret_version_secret" foreign key ("secretId", "organizationId") references "secret" ("id", "organizationId") on update no action on delete restrict;`);
    this.addSql(`alter table "secret_version" add constraint "CHK_secret_version_principal_type" check ("createdByPrincipalType" in ('human'));`);
    this.addSql(`alter table "secret_version" add constraint "CHK_secret_version_resource_version" check ("resourceVersion" > 0);`);
    this.addSql(`alter table "secret_version" add constraint "CHK_secret_version_positive" check ("version" > 0);`);

    this.addSql(`alter table "sanctions_subject" add constraint "FK_sanctions_subject_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "sanctions_subject" add constraint "CHK_sanctions_subject_address_lowercase" check ("address" is null or "address" = lower("address"));`);
    this.addSql(`alter table "sanctions_subject" add constraint "CHK_sanctions_subject_side" check ("side" in ('customer', 'host'));`);
    this.addSql(`alter table "sanctions_subject" add constraint "CHK_sanctions_subject_kind" check ("kind" in ('user', 'billing_profile', 'team_safe', 'payer', 'host_profile', 'host_tax_profile', 'payout_wallet', 'payout_pin'));`);

    this.addSql(`alter table "sanctions_case" add constraint "FK_sanctions_case_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "sanctions_case" add constraint "FK_sanctions_case_decided_by" foreign key ("decidedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "sanctions_case" add constraint "CHK_sanctions_case_blocked_property" check ("blockedUnpostedMicroUsd" >= 0 and "blockedPropertyMicroUsd" >= "blockedUnpostedMicroUsd");`);
    this.addSql(`alter table "sanctions_case" add constraint "CHK_sanctions_case_status" check ("status" in ('pending_review', 'confirmed', 'cleared', 'delisting_candidate', 'delisted', 'licensed'));`);
    this.addSql(`alter table "sanctions_case" add constraint "CHK_sanctions_case_strength" check ("strength" in ('strong', 'possible', 'region'));`);
    this.addSql(`alter table "sanctions_case" add constraint "CHK_sanctions_case_side" check ("side" in ('customer', 'host'));`);

    this.addSql(`alter table "sanctions_appeal" add constraint "FK_sanctions_appeal_case" foreign key ("caseId") references "sanctions_case" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "sanctions_appeal" add constraint "FK_sanctions_appeal_submitted_by" foreign key ("submittedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "sanctions_appeal" add constraint "FK_sanctions_appeal_decided_by" foreign key ("decidedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "sanctions_appeal" add constraint "CHK_sanctions_appeal_decision" check (("decision" is null or "decision" in ('upheld', 'rejected')) and ("decision" is null) = ("decidedAt" is null));`);

    this.addSql(`alter table "registry" add constraint "FK_registry_organization" foreign key ("organizationId") references "organization" ("id") on delete restrict;`);
    this.addSql(`alter table "registry" add constraint "CHK_registry_type" check ("registryType" in ('cloud', 'internal', 'transient', 'backup'));`);

    this.addSql(`alter table "project" add constraint "FK_project_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "project" add constraint "FK_project_created_by" foreign key ("createdBy") references "user" ("id") on update no action on delete set null;`);

    this.addSql(`alter table "project_tag" add constraint "FK_project_tag_project" foreign key ("projectId") references "project" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "project_tag" add constraint "FK_project_tag_tag" foreign key ("tagId") references "tag" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "payment_wallet" add constraint "FK_payment_wallet_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "payment_wallet" add constraint "FK_payment_wallet_linked_by_user" foreign key ("linkedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "payment_wallet" add constraint "CHK_payment_wallet_sanctions_status" check ("sanctionsStatus" in ('clear', 'possible', 'strong', 'unchecked'));`);

    this.addSql(`alter table "payment_channel" add constraint "FK_payment_channel_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "payment_channel" add constraint "FK_payment_channel_latest_voucher" foreign key ("latestVoucherId") references "payment_voucher" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "payment_channel" add constraint "CHK_payment_channel_amounts" check ("chargedMicroUsd" >= 0 and "issuedMicroUsd" >= 0 and "signedMicroUsd" >= 0 and "claimedMicroUsd" >= 0 and "writtenOffMicroUsd" >= 0 and "unsignedWrittenOffMicroUsd" >= 0 and "creditedMicroUsd" >= 0 and "allocatedMicroUsd" >= 0 and "signedMicroUsd" <= "issuedMicroUsd" and "claimedMicroUsd" + "writtenOffMicroUsd" <= "signedMicroUsd" and "allocatedMicroUsd" <= "claimedMicroUsd" + "creditedMicroUsd" and "signedMicroUsd" + "unsignedWrittenOffMicroUsd" <= "chargedMicroUsd");`);
    this.addSql(`alter table "payment_channel" add constraint "CHK_payment_channel_voucher_error" check ("voucherError" is null or "voucherError" in ('customer_balance', 'signer_cap', 'signer_budget', 'signer_missing', 'signer_thawing', 'signer_revoked', 'signer_expired', 'monthly_budget', 'account_suspended', 'deposits_denied', 'sanctions_case'));`);

    this.addSql(`alter table "payment_voucher" add constraint "FK_payment_voucher_channel" foreign key ("paymentChannelId") references "payment_channel" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "payment_voucher" add constraint "CHK_payment_voucher_signature" check (("signature" is null) = ("signerAddress" is null) and ("signature" is null) = ("signedAt" is null));`);
    this.addSql(`alter table "payment_voucher" add constraint "CHK_payment_voucher_amount" check ("sequence" > 0 and "cumulativeMicroUsd" > 0);`);

    this.addSql(`alter table "organization_suspension" add constraint "FK_organization_suspension_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "organization_suspension" add constraint "CHK_organization_suspension_grace" check ("cleanupGracePeriodHours" >= 0);`);
    this.addSql(`alter table "organization_suspension" add constraint "CHK_organization_suspension_kind" check ("kind" in ('manual', 'email_unverified', 'owner_banned', 'abuse', 'payment_review', 'sanctions', 'contract_ended'));`);

    this.addSql(`alter table "organizationRole" add constraint "organizationRole_organizationId_fk" foreign key ("organizationId") references "organization" ("id") on delete cascade;`);

    this.addSql(`alter table "organization_quota_increase_request" add constraint "FK_quota_increase_request_organization" foreign key ("organizationId") references "organization" ("id") on delete cascade;`);
    this.addSql(`alter table "organization_quota_increase_request" add constraint "FK_quota_increase_request_requested_by" foreign key ("requestedBy") references "user" ("id") on delete set null;`);
    this.addSql(`alter table "organization_quota_increase_request" add constraint "FK_quota_increase_request_reviewed_by" foreign key ("reviewedBy") references "user" ("id") on delete set null;`);
    this.addSql(`alter table "organization_quota_increase_request" add constraint "CHK_quota_increase_request_amounts" check ("requestedCpu" >= 0 and "requestedMemory" >= 0 and "requestedDisk" >= 0 and "requestedGpu" >= 0);`);
    this.addSql(`alter table "organization_quota_increase_request" add constraint "CHK_quota_increase_request_review" check (("status" = 'pending') = ("reviewedAt" is null));`);
    this.addSql(`alter table "organization_quota_increase_request" add constraint "CHK_quota_increase_request_status" check ("status" in ('pending', 'approved', 'denied'));`);

    this.addSql(`alter table "organization_quota" add constraint "organization_quota_organizationId_fk" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "organization_limits" add constraint "organization_limits_organizationId_fk" foreign key ("organizationId") references "organization" ("id") on update cascade on delete cascade;`);
    this.addSql(`alter table "organization_limits" add constraint "CHK_organization_limits_archive_after_stopped_days" check ("archiveAfterStoppedDays" is null or "archiveAfterStoppedDays" between 0 and 30);`);

    this.addSql(`alter table "organization_funding" add constraint "FK_organization_funding_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "organization_funding" add constraint "CHK_organization_funding_runway_warning" check ("runwayWarning" is null or "runwayWarning" in ('day', 'hour'));`);

    this.addSql(`alter table "organization_egress_month" add constraint "FK_organization_egress_month_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "organization_egress_month" add constraint "CHK_organization_egress_month_bytes" check ("egressBytes" >= 0);`);

    this.addSql(`alter table "notification_channel" add constraint "FK_notification_channel_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "notification_channel" add constraint "CHK_notification_channel_failure" check (("failingSince" is null) = ("lastError" is null));`);
    this.addSql(`alter table "notification_channel" add constraint "CHK_notification_channel_enabled_state" check (("enabled" and "disabledReason" is null and "disabledAt" is null) or (not "enabled" and "disabledReason" is not null and "disabledAt" is not null));`);
    this.addSql(`alter table "notification_channel" add constraint "CHK_notification_channel_disabled_reason" check ("disabledReason" is null or "disabledReason" in ('manual', 'failing'));`);
    this.addSql(`alter table "notification_channel" add constraint "CHK_notification_channel_type" check ("type" in ('slack', 'telegram', 'discord', 'email', 'gotify', 'ntfy', 'mattermost', 'pushover', 'custom', 'lark', 'teams'));`);

    this.addSql(`alter table "machine" add constraint "FK_machine_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine" add constraint "FK_machine_latest_benchmark" foreign key ("latestBenchmarkId") references "machine_benchmark" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "machine" add constraint "CHK_machine_max_unposted" check ("maxUnpostedMicroUsd" is null or "maxUnpostedMicroUsd" between 1 and 1000000000000);`);
    this.addSql(`alter table "machine" add constraint "CHK_machine_offer" check (("offeredVcpus" is null or "offeredVcpus" between 1 and 1024) and ("offeredMemoryGib" is null or "offeredMemoryGib" between 1 and 16384) and ("offeredDiskGib" is null or "offeredDiskGib" between 1 and 1048576));`);
    this.addSql(`alter table "machine" add constraint "CHK_machine_maintenance_window" check (("maintenanceWindowStartMinute" is null and "maintenanceWindowDurationMinutes" is null) or ("maintenanceWindowStartMinute" between 0 and 1439 and "maintenanceWindowDurationMinutes" between 60 and 720));`);
    this.addSql(`alter table "machine" add constraint "CHK_machine_category" check ("category" is null or "category" in ('general', 'high_memory', 'gpu'));`);
    this.addSql(`alter table "machine" add constraint "CHK_machine_admin_tier_cap" check ("adminTierCap" is null or "adminTierCap" in ('private', 'community', 'verified', 'datacenter'));`);
    this.addSql(`alter table "machine" add constraint "CHK_machine_tier" check ("tier" in ('private', 'community', 'verified', 'datacenter'));`);
    this.addSql(`alter table "machine" add constraint "CHK_machine_gpu" check (("gpuCount" = 0 and "gpuType" is null) or ("gpuCount" > 0 and "gpuType" is not null));`);

    this.addSql(`alter table "supplier_account" add constraint "FK_supplier_account_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "supplier_account" add constraint "FK_supplier_account_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "supplier_account" add constraint "CHK_supplier_account_payout_change" check (("pendingPayoutAddress" is null) = ("pendingEffectiveAt" is null));`);
    this.addSql(`alter table "supplier_account" add constraint "CHK_supplier_account_amounts" check ("lockedMicroUsd" >= 0 and "availableMicroUsd" >= 0 and "postedTotalMicroUsd" >= 0 and "withdrawnTotalMicroUsd" >= 0);`);

    this.addSql(`alter table "snapshot_machine" add constraint "FK_snapshot_machine_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "machine_threshold" add constraint "FK_machine_threshold_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_threshold" add constraint "CHK_machine_threshold_notified" check ("notifiedAt" is null or "exceededSince" is not null);`);
    this.addSql(`alter table "machine_threshold" add constraint "CHK_machine_threshold_limit" check ("limitPercent" between 1 and 100);`);
    this.addSql(`alter table "machine_threshold" add constraint "CHK_machine_threshold_metric" check ("metric" in ('CPU', 'Memory', 'Disk'));`);

    this.addSql(`alter table "machine_snapshot_target" add constraint "FK_machine_snapshot_target_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "machine_session" add constraint "FK_machine_session_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_session" add constraint "CHK_machine_session_generation" check ("generation" > 0);`);

    this.addSql(`alter table "machine_revocation" add constraint "FK_machine_revocation_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_revocation" add constraint "CHK_machine_revocation_erase" check (("state" not in ('erase_ordered', 'erased') or "eraseOrderedAt" is not null) and ("state" not in ('evacuating', 'evacuated') or "eraseOrderedAt" is null) and ("eraseOrderedAt" is not null) = ("eraseCaseId" is not null) and ("erasedAt" is not null) = ("state" = 'erased') and ("cancelledAt" is not null) = ("state" = 'cancelled'));`);
    this.addSql(`alter table "machine_revocation" add constraint "CHK_machine_revocation_progress" check ("remainingWorkloads" >= 0 and "remainingVolumes" >= 0 and "remainingBytes" >= 0 and "restoreAttempts" >= 0);`);
    this.addSql(`alter table "machine_revocation" add constraint "CHK_machine_revocation_reason" check ("reason" in ('legal'));`);
    this.addSql(`alter table "machine_revocation" add constraint "CHK_machine_revocation_state" check ("state" in ('evacuating', 'evacuated', 'erase_ordered', 'erased', 'cancelled'));`);
    this.addSql(`create or replace function "machine_revocation_machine_revocation_record_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' then
			if OLD."state" = 'cancelled'
				or current_setting('snapflow.financial_retention', true) = 'on' then
				return OLD; 			end if; 			raise exception 'The revocation of machine % is a record and cannot be deleted.', OLD."machineId"
				using errcode = 'integrity_constraint_violation'; 		end if; 		if OLD."state" = 'erased'
			or (OLD."state" = 'cancelled' and NEW."state" <> OLD."state")
			or (OLD."state" = 'erase_ordered' and NEW."state" in ('evacuating', 'evacuated'))
			or NEW."machineId" <> OLD."machineId"
			or NEW."startedAt" <> OLD."startedAt"
			or (OLD."escalatedAt" is not null and NEW."escalatedAt" is distinct from OLD."escalatedAt")
			or (OLD."eraseOrderedAt" is not null and NEW."eraseOrderedAt" is distinct from OLD."eraseOrderedAt") then
			raise exception 'The revocation of machine % is a record and cannot go back from %.', OLD."machineId", OLD."state"
				using errcode = 'integrity_constraint_violation'; 		end if; 		return NEW; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "machine_revocation_record" BEFORE UPDATE OR DELETE on "machine_revocation" for each ROW execute function "machine_revocation_machine_revocation_record_fn"();`);

    this.addSql(`alter table "machine_public_address" add constraint "FK_machine_public_address_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "machine_observation" add constraint "FK_machine_observation_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_observation" add constraint "FK_machine_observation_session" foreign key ("sessionId") references "machine_session" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_observation" add constraint "CHK_machine_observation_generation" check ("generation" > 0);`);

    this.addSql(`alter table "machine_host_key" add constraint "FK_machine_host_key_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "machine_health_gap" add constraint "FK_machine_health_gap_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_health_gap" add constraint "CHK_machine_health_gap_order" check ("endAt" > "startAt");`);

    this.addSql(`alter table "machine_fingerprint_component" add constraint "FK_machine_fingerprint_component_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_fingerprint_component" add constraint "CHK_machine_fingerprint_component_kind" check ("kind" in ('smbios_uuid', 'board_serial', 'disk_serial', 'disk_wwid', 'gpu_uuid'));`);

    this.addSql(`alter table "machine_edge_binding" add constraint "FK_machine_edge_binding_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_edge_binding" add constraint "FK_machine_edge_binding_edge" foreign key ("edgeId") references "network_edge" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_edge_binding" add constraint "CHK_machine_edge_binding_carrier" check ("observedCarrier" IS NULL OR "observedCarrier" IN ('quic', 'http2'));`);
    this.addSql(`alter table "machine_edge_binding" add constraint "CHK_machine_edge_binding_loss" check ("observedLossRatio" is null or ("observedLossRatio"::numeric >= 0 and "observedLossRatio"::numeric <= 1));`);
    this.addSql(`alter table "machine_edge_binding" add constraint "CHK_machine_edge_binding_rtt" check ("observedRttMilliseconds" is null or "observedRttMilliseconds"::numeric >= 0);`);
    this.addSql(`alter table "machine_edge_binding" add constraint "CHK_machine_edge_binding_observed_state" check ("observedState" IN ('pending', 'active', 'replacing', 'draining', 'failed', 'released'));`);
    this.addSql(`alter table "machine_edge_binding" add constraint "CHK_machine_edge_binding_desired_state" check ("desiredState" IN ('active', 'draining', 'released'));`);
    this.addSql(`alter table "machine_edge_binding" add constraint "CHK_machine_edge_binding_session_generation" check ("machineSessionGeneration" > 0);`);
    this.addSql(`alter table "machine_edge_binding" add constraint "CHK_machine_edge_binding_target_revision" check ("targetRevision" > 0);`);
    this.addSql(`alter table "machine_edge_binding" add constraint "CHK_machine_edge_binding_revision" check ("revision" > 0);`);

    this.addSql(`alter table "machine_connection_coverage" add constraint "FK_machine_connection_coverage_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "machine_benchmark" add constraint "FK_machine_benchmark_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_benchmark" add constraint "CHK_machine_benchmark_shape" check ("cpu" > 0 and "memoryGib" > 0 and "gpu" >= 0 and ("diskGib" > 0 or "state" = 'deferred'));`);
    this.addSql(`alter table "machine_benchmark" add constraint "CHK_machine_benchmark_attempt" check ("attempt" > 0);`);
    this.addSql(`alter table "machine_benchmark" add constraint "CHK_machine_benchmark_window" check ("challengeExpiresAt" > "issuedAt");`);
    this.addSql(`alter table "machine_benchmark" add constraint "CHK_machine_benchmark_validity" check (("state" = 'passed') = ("validUntil" is not null));`);
    this.addSql(`alter table "machine_benchmark" add constraint "CHK_machine_benchmark_deferral" check (("state" = 'deferred') = ("deferralReason" is not null and "nextAttemptAt" is not null));`);
    this.addSql(`alter table "machine_benchmark" add constraint "CHK_machine_benchmark_deferral_reason" check ("deferralReason" is null or "deferralReason" in ('machine_busy', 'insufficient_capacity', 'gpu_unavailable', 'deadline_exceeded', 'speedtest_unavailable', 'challenge_expired', 'retryable_failure'));`);
    this.addSql(`alter table "machine_benchmark" add constraint "CHK_machine_benchmark_state" check ("state" in ('pending', 'passed', 'deferred', 'failed'));`);
    this.addSql(`alter table "machine_benchmark" add constraint "CHK_machine_benchmark_trigger" check ("trigger" in ('registration', 'inventory_change', 'release_change', 'retry', 'renewal', 'host_request'));`);

    this.addSql(`alter table "machine_assessment" add constraint "FK_machine_assessment_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_assessment" add constraint "CHK_machine_assessment_restriction_reason" check ("restrictionReason" is null or "restrictionReason" in ('reliability_degraded', 'usage_attestation_insufficient', 'evidence_quarantined'));`);
    this.addSql(`alter table "machine_assessment" add constraint "CHK_machine_assessment_health" check ("healthBasisPoints" >= 0 and "healthBasisPoints" <= 10000);`);
    this.addSql(`alter table "machine_assessment" add constraint "CHK_machine_assessment_uptime" check ("uptimeBasisPoints" >= 0 and "uptimeBasisPoints" <= 10000);`);
    this.addSql(`alter table "machine_assessment" add constraint "CHK_machine_assessment_attestation" check ("attestationBasisPoints" >= 0 and "attestationBasisPoints" <= 10000);`);
    this.addSql(`alter table "machine_assessment" add constraint "CHK_machine_assessment_placement_evidence" check ("successMass" >= '0'::double precision and "failureMass" >= '0'::double precision and "placementWindow" >= 1);`);
    this.addSql(`alter table "machine_assessment" add constraint "CHK_machine_assessment_sample_counts" check ("successfulSamples" >= 0 and "machineAttributableFailures" >= 0 and "unattributedFailureCount" >= 0 and "neutralEventCount" >= 0 and "quarantinedLineCount" >= 0 and "reconciledWindowCount" >= 0 and "relapseCount" >= 0 and "platformObservedEventCount" >= 0 and "platformCausedEventCount" >= 0);`);
    this.addSql(`alter table "machine_assessment" add constraint "CHK_machine_assessment_trust_stage" check ("trustStage" in ('probationary', 'established', 'restricted', 'recovering'));`);
    this.addSql(`alter table "machine_assessment" add constraint "CHK_machine_assessment_reliability" check ("reliabilityBasisPoints" >= 0 and "reliabilityBasisPoints" <= 10000);`);

    this.addSql(`alter table "job" add constraint "FK_job_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "job" add constraint "CHK_job_assignment_generation" check ("assignmentGeneration" is null or "assignmentGeneration" > 0);`);
    this.addSql(`alter table "job" add constraint "CHK_job_active_lease" check (status <> 'in_progress' or ("leaseToken" is not null and "leaseExpiresAt" is not null and "leasedBySessionId" is not null and attempt > 0));`);
    this.addSql(`alter table "job" add constraint "CHK_job_attempt_bounds" check (attempt >= 0 and "maxAttempts" > 0 and attempt <= "maxAttempts");`);
    this.addSql(`alter table "job" add constraint "CHK_job_type" check ("type" in ('create_workload_backup', 'backup_volumes', 'backup_detached_volume', 'build_image', 'prepare_compose', 'publish_snapshot', 'inspect_snapshot_in_registry', 'snapshot_workload', 'delete_volume', 'resize_volume', 'restore_volume', 'qualify_machine', 'benchmark_machine', 'free_disk_space', 'restart_container', 'run_command', 'exec_to_object', 'exec_from_object', 'archive_to_object', 'extract_from_object'));`);

    this.addSql(`alter table "machine_qualification_challenge" add constraint "FK_machine_qualification_challenge_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_qualification_challenge" add constraint "FK_machine_qualification_challenge_session" foreign key ("machineSessionId") references "machine_session" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_qualification_challenge" add constraint "FK_machine_qualification_challenge_job" foreign key ("jobId") references "job" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_qualification_challenge" add constraint "CHK_machine_qualification_canary_credit" check ("canaryCreditMicroUsd" >= 0);`);
    this.addSql(`alter table "machine_qualification_challenge" add constraint "CHK_machine_qualification_challenge_expiry" check ("expiresAt" > "issuedAt");`);
    this.addSql(`alter table "machine_qualification_challenge" add constraint "CHK_machine_qualification_challenge_state" check ("state" in ('pending', 'accepted', 'rejected', 'expired'));`);
    this.addSql(`alter table "machine_qualification_challenge" add constraint "CHK_machine_qualification_challenge_session_generation" check ("machineSessionGeneration" > 0);`);

    this.addSql(`alter table "machine_qualification_evidence" add constraint "FK_machine_qualification_evidence_challenge" foreign key ("challengeId") references "machine_qualification_challenge" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_qualification_evidence" add constraint "CHK_machine_qualification_evidence_verdict" check ("verdict" in ('accepted', 'rejected'));`);

    this.addSql(`alter table "log_volume" add constraint "FK_log_volume_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "log_volume" add constraint "FK_log_volume_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "log_volume" add constraint "CHK_log_volume_source_kind" check ("sourceKind" in ('workload', 'deployment'));`);
    this.addSql(`alter table "log_volume" add constraint "CHK_log_volume_bytes" check ("bytes" >= 0);`);

    this.addSql(`alter table "host_tax_profile" add constraint "FK_host_tax_profile_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_tax_profile" add constraint "CHK_host_tax_profile_status" check ("status" in ('none', 'requested', 'submitted', 'invalid', 'expired'));`);

    this.addSql(`alter table "host_tax_form" add constraint "FK_host_tax_form_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_tax_form" add constraint "CHK_host_tax_form_tin" check (("tinCiphertext" is null) = ("tinLast4" is null) and ("tinCiphertext" is null) = ("tinFingerprint" is null));`);
    this.addSql(`alter table "host_tax_form" add constraint "CHK_host_tax_form_tin_type" check ("tinType" in ('ssn', 'ein', 'itin', 'foreign', 'none'));`);
    this.addSql(`alter table "host_tax_form" add constraint "CHK_host_tax_form_form_kind" check ("formKind" in ('w9', 'w8ben', 'w8bene'));`);
    this.addSql(`create or replace function "host_tax_form_host_tax_form_immutable_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' and current_setting('snapflow.financial_retention', true) = 'on' then
			return OLD; 		end if; 		if TG_OP = 'UPDATE' and OLD."invalidatedAt" is null and NEW."invalidatedAt" is not null
			and to_jsonb(NEW) - 'invalidatedAt' = to_jsonb(OLD) - 'invalidatedAt' then
			return NEW; 		end if; 		raise exception 'A signed tax form is a record; a new signature is a new form.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "host_tax_form_immutable" BEFORE UPDATE OR DELETE on "host_tax_form" for each ROW execute function "host_tax_form_host_tax_form_immutable_fn"();`);

    this.addSql(`alter table "host_tax_year" add constraint "FK_host_tax_year_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_tax_year" add constraint "FK_host_tax_year_recipient_form" foreign key ("recipientFormId") references "host_tax_form" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_tax_year" add constraint "CHK_host_tax_year_tin_fingerprint" check (("recipientTinCiphertext" is null) = ("recipientTinFingerprint" is null));`);
    this.addSql(`alter table "host_tax_year" add constraint "CHK_host_tax_year_filed_closed" check ("filingStatus" not in ('filed', 'corrected') or ("closedAt" is not null and "reportable"));`);
    this.addSql(`alter table "host_tax_year" add constraint "CHK_host_tax_year_amounts" check ("postedMicroUsd" >= 0 and "reducedMicroUsd" >= 0 and "withdrawnMicroUsd" >= 0 and "withdrawalCount" >= 0 and "carriedPostedMicroUsd" >= 0 and "carriedWithdrawnMicroUsd" >= 0 and "carriedWithdrawalCount" >= 0);`);
    this.addSql(`alter table "host_tax_year" add constraint "CHK_host_tax_year_filing_status" check ("filingStatus" in ('none', 'ready', 'filed', 'corrected'));`);
    this.addSql(`alter table "host_tax_year" add constraint "CHK_host_tax_year_information_return" check ("informationReturn" in ('none', 'nec', 'misc'));`);
    this.addSql(`create or replace function "host_tax_year_filed_guard_fn"() returns trigger as \$\$declare
	filed_return "host_tax_year"%rowtype; begin
	if TG_OP = 'UPDATE' and OLD."filingStatus" in ('filed', 'corrected') and NEW."filingStatus" not in ('filed', 'corrected') then
		raise exception 'The filed tax return of organization % for % cannot become unfiled.', NEW."organizationId", NEW.year
			using errcode = 'integrity_constraint_violation'; 	end if; 	select * into filed_return
	from "host_tax_year" tax_year
	where tax_year."organizationId" = NEW."organizationId" and tax_year.year = NEW.year; 	if not found or filed_return."filingStatus" not in ('filed', 'corrected') then
		return null; 	end if; 	if not exists (
		select 1
		from "host_tax_filing" filing
		where filing."organizationId" = filed_return."organizationId"
		  and filing.year = filed_return.year
		  and not exists (select 1 from "host_tax_filing" later where later."correctsFilingId" = filing.id)
		  and filing."informationReturn" = filed_return."informationReturn"
		  and filing."postedMicroUsd" = filed_return."postedMicroUsd"
		  and filing."reducedMicroUsd" = filed_return."reducedMicroUsd"
		  and filing.recipient is not distinct from filed_return.recipient
		  and filing."recipientTinCiphertext" is not distinct from filed_return."recipientTinCiphertext"
		  and filing."recipientTinFingerprint" is not distinct from filed_return."recipientTinFingerprint"
		  and filing."filingReference" is not distinct from filed_return."filingReference"
	) then
		raise exception 'The filed tax return of organization % for % differs from its latest filing record; file a correction.', filed_return."organizationId", filed_return.year
			using errcode = 'integrity_constraint_violation'; 	end if; 	return null; end; \$\$ language plpgsql;`);
    this.addSql(`create constraint trigger "host_tax_year_filed_guard" after insert or update on "host_tax_year"
	deferrable initially deferred for each row execute function "host_tax_year_filed_guard_fn"();`);

    this.addSql(`alter table "host_tax_filing" add constraint "FK_host_tax_filing_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_tax_filing" add constraint "FK_host_tax_filing_corrects" foreign key ("correctsFilingId") references "host_tax_filing" ("id") on update no action on delete no action;`);
    this.addSql(`alter table "host_tax_filing" add constraint "CHK_host_tax_filing_corrects_other" check ("correctsFilingId" is null or "correctsFilingId" <> "id");`);
    this.addSql(`alter table "host_tax_filing" add constraint "CHK_host_tax_filing_tin_fingerprint" check (("recipientTinCiphertext" is null) = ("recipientTinFingerprint" is null));`);
    this.addSql(`alter table "host_tax_filing" add constraint "CHK_host_tax_filing_note" check (("kind" = 'reference_amendment') = ("note" is not null));`);
    this.addSql(`alter table "host_tax_filing" add constraint "CHK_host_tax_filing_original" check (("kind" = 'original') = ("correctsFilingId" is null));`);
    this.addSql(`alter table "host_tax_filing" add constraint "CHK_host_tax_filing_kind" check ("kind" in ('original', 'correction', 'replacement', 'reference_amendment'));`);
    this.addSql(`alter table "host_tax_filing" add constraint "CHK_host_tax_filing_amounts" check ("postedMicroUsd" >= 0 and "reducedMicroUsd" >= 0);`);
    this.addSql(`alter table "host_tax_filing" add constraint "CHK_host_tax_filing_information_return" check ("informationReturn" in ('nec', 'misc'));`);
    this.addSql(`create or replace function "host_tax_filing_chain_guard_fn"() returns trigger as \$\$declare
	superseded "host_tax_filing"%rowtype; begin
	if NEW."correctsFilingId" is null then
		return NEW; 	end if; 	select * into superseded from "host_tax_filing" filing where filing.id = NEW."correctsFilingId"; 	if not found or superseded."organizationId" <> NEW."organizationId" or superseded.year <> NEW.year then
		raise exception 'A tax filing can only supersede a filing of the same organization and year.'
			using errcode = 'integrity_constraint_violation'; 	end if; 	if NEW.kind = 'reference_amendment' and not (
		NEW."informationReturn" = superseded."informationReturn"
		and NEW."postedMicroUsd" = superseded."postedMicroUsd"
		and NEW."reducedMicroUsd" = superseded."reducedMicroUsd"
		and NEW.recipient is not distinct from superseded.recipient
		and NEW."recipientTinCiphertext" is not distinct from superseded."recipientTinCiphertext"
		and NEW."recipientTinFingerprint" is not distinct from superseded."recipientTinFingerprint"
		and NEW."filedAt" = superseded."filedAt"
		and NEW."filingReference" <> superseded."filingReference"
	) then
		raise exception 'A receipt amendment of organization % for % may change the filing reference only; file a correction for anything else.', NEW."organizationId", NEW.year
			using errcode = 'integrity_constraint_violation'; 	end if; 	if NEW.kind = 'correction' and NEW."informationReturn" <> superseded."informationReturn" then
		raise exception 'A corrected return of organization % for % stays on the form of the filing it corrects; a return filed on the wrong form is corrected to zero on that form and replaced by a return on the right form.', NEW."organizationId", NEW.year
			using errcode = 'integrity_constraint_violation'; 	end if; 	if NEW.kind = 'replacement' and not (
		superseded.kind = 'correction'
		and superseded."postedMicroUsd" = 0
		and superseded."reducedMicroUsd" = 0
		and NEW."informationReturn" <> superseded."informationReturn"
	) then
		raise exception 'A replacement return of organization % for % follows a correction to zero on another form only.', NEW."organizationId", NEW.year
			using errcode = 'integrity_constraint_violation'; 	end if; 	return NEW; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "host_tax_filing_chain_guard" before insert on "host_tax_filing"
	for each row execute function "host_tax_filing_chain_guard_fn"();`);
    this.addSql(`create or replace function "host_tax_filing_host_tax_filing_immutable_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' and current_setting('snapflow.financial_retention', true) = 'on' then
			return OLD; 		end if; 		raise exception 'Filed tax returns are immutable; file a correction.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "host_tax_filing_immutable" BEFORE UPDATE OR DELETE on "host_tax_filing" for each ROW execute function "host_tax_filing_host_tax_filing_immutable_fn"();`);

    this.addSql(`alter table "host_profile" add constraint "FK_host_profile_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "host_profile" add constraint "CHK_host_profile_verified" check (("verificationStatus" = 'verified') = ("verifiedAt" is not null and "verificationExpiresAt" is not null and "verificationKind" is not null));`);
    this.addSql(`alter table "host_profile" add constraint "CHK_host_profile_verification_kind" check ("verificationKind" is null or "verificationKind" in ('business', 'datacenter'));`);
    this.addSql(`alter table "host_profile" add constraint "CHK_host_profile_verification_status" check ("verificationStatus" in ('none', 'pending', 'verified', 'revoked'));`);

    this.addSql(`alter table "destination" add constraint "FK_destination_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "destination" add constraint "CHK_destination_encryption" check (not "encryptionEnabled" or "encryptionRecipient" is not null);`);
    this.addSql(`alter table "destination" add constraint "CHK_destination_encryption_key" check (("encryptedEncryptionKey" is null) = ("encryptionRecipient" is null));`);

    this.addSql(`alter table "backup_purge" add constraint "FK_backup_purge_destination" foreign key ("destinationId") references "destination" ("id") on update no action on delete no action;`);

    this.addSql(`alter table "delivery_message" add constraint "FK_delivery_message_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "delivery_message" add constraint "CHK_delivery_message_kind" check ("kind" in ('webhook', 'channel', 'email'));`);

    this.addSql(`alter table "delegated_signer" add constraint "FK_delegated_signer_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);

    this.addSql(`alter table "signature_audit" add constraint "FK_signature_audit_delegated_signer" foreign key ("delegatedSignerId") references "delegated_signer" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "signature_audit" add constraint "FK_signature_audit_voucher" foreign key ("voucherId") references "payment_voucher" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "signature_audit" add constraint "CHK_signature_audit_kind" check ("kind" in ('voucher', 'signer_proof'));`);

    this.addSql(`alter table "database_certificate_authority" add constraint "FK_database_certificate_authority_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "billing_tax_evidence" add constraint "FK_billing_tax_evidence_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`create or replace function "billing_tax_evidence_billing_tax_evidence_insert_only_fn"() returns trigger as \$\$ begin if TG_OP = 'DELETE' and current_setting('snapflow.personal_data_retention', true) = 'on' then
			return OLD; 		end if; 		raise exception 'Billing tax evidence is insert-only; a change of the billing details adds a row.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "billing_tax_evidence_insert_only" BEFORE UPDATE OR DELETE on "billing_tax_evidence" for each ROW execute function "billing_tax_evidence_billing_tax_evidence_insert_only_fn"();`);

    this.addSql(`alter table "billing_receipt" add constraint "FK_billing_receipt_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "billing_profile" add constraint "FK_billing_profile_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "billing_profile" add constraint "CHK_billing_profile_vat_id_check" check ("vatIdValidatedAt" is null or "vatIdRejectedAt" is null);`);
    this.addSql(`alter table "billing_profile" add constraint "CHK_billing_profile_vat_id_confirmation" check (("vatIdValidatedAt" is null) = ("vatIdConfirmedAt" is null) and ("vatIdConfirmedAt" is null or ("vatIdCheckedAt" is not null and "vatIdCheckedAt" >= "vatIdConfirmedAt")));`);
    this.addSql(`alter table "billing_profile" add constraint "CHK_billing_profile_business_name" check ("customerType" <> 'business' or "legalName" is not null);`);
    this.addSql(`alter table "billing_profile" add constraint "CHK_billing_profile_customer_type" check ("customerType" in ('consumer', 'business'));`);
    this.addSql(`create or replace function "billing_profile_billing_profile_tax_evidence_fn"() returns trigger as \$\$ begin if TG_OP = 'INSERT' or (NEW."customerType", NEW."country", NEW."declaredCountry", NEW."ipCountryAtDeclaration", NEW."ipRegionAtDeclaration", NEW."declaredAt", NEW."taxIdCiphertext", NEW."vatIdValidatedAt", NEW."vatIdConfirmedAt", NEW."vatIdValidationName", NEW."vatIdRejectedAt") is distinct from (OLD."customerType", OLD."country", OLD."declaredCountry", OLD."ipCountryAtDeclaration", OLD."ipRegionAtDeclaration", OLD."declaredAt", OLD."taxIdCiphertext", OLD."vatIdValidatedAt", OLD."vatIdConfirmedAt", OLD."vatIdValidationName", OLD."vatIdRejectedAt") then
			insert into "billing_tax_evidence" ("organizationId", "customerType", "country", "declaredCountry", "ipCountryAtDeclaration", "ipRegionAtDeclaration", "declaredAt", "taxIdCiphertext", "vatIdValidatedAt", "vatIdConfirmedAt", "vatIdValidationName", "vatIdRejectedAt", "recordedAt")
			values (NEW."organizationId", NEW."customerType", NEW."country", NEW."declaredCountry", NEW."ipCountryAtDeclaration", NEW."ipRegionAtDeclaration", NEW."declaredAt", NEW."taxIdCiphertext", NEW."vatIdValidatedAt", NEW."vatIdConfirmedAt", NEW."vatIdValidationName", NEW."vatIdRejectedAt", clock_timestamp()); 		end if; 		return null; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "billing_profile_tax_evidence" AFTER INSERT OR UPDATE on "billing_profile" for each ROW execute function "billing_profile_billing_profile_tax_evidence_fn"();`);

    this.addSql(`alter table "billing_budget_version" add constraint "FK_billing_budget_version_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);

    this.addSql(`alter table "billing_budget" add constraint "billing_budget_organizationId_fkey" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "billing_budget" add constraint "CHK_billing_budget_warning" check ("warningThresholdBasisPoints" >= 1 and "warningThresholdBasisPoints" <= 10000);`);
    this.addSql(`alter table "billing_budget" add constraint "CHK_billing_budget_mode" check (mode in ('alert', 'block_new'));`);
    this.addSql(`alter table "billing_budget" add constraint "CHK_billing_budget_amounts" check ("monthlyLimitMicroUsd" > 0);`);
    this.addSql(`alter table "billing_budget" add constraint "CHK_billing_budget_version" check ("resourceVersion" > 0);`);

    this.addSql(`alter table "auto_sweep" add constraint "FK_auto_sweep_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "auto_sweep" add constraint "CHK_auto_sweep_failure" check ("failure" in ('relay_fee_above_cap', 'reverted', 'transaction_failed'));`);

    this.addSql(`alter table "apikey" add constraint "apikey_reference_id_fk" foreign key ("referenceId") references "organization" ("id") on delete cascade;`);

    this.addSql(`alter table "api_key_budget" add constraint "FK_api_key_budget_api_key" foreign key ("apiKeyId") references "apikey" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "api_key_budget" add constraint "FK_api_key_budget_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "api_key_budget" add constraint "CHK_api_key_budget_limits" check (("computeSpendLimitMicroUsd" is null or "computeSpendLimitMicroUsd" > 0) and ("maxConcurrentSandboxes" is null or "maxConcurrentSandboxes" > 0));`);

    this.addSql(`alter table "ofac_report" add constraint "FK_ofac_report_case" foreign key ("caseId") references "sanctions_case" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "ofac_report" add constraint "FK_ofac_report_filed_by" foreign key ("filedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "ofac_report" add constraint "FK_ofac_report_closed_by" foreign key ("closedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "ofac_report" add constraint "CHK_ofac_report_filed" check (("filedAt" is null) = ("orsReference" is null) and ("closedAt" is null) = ("closedNote" is null) and ("filedAt" is null or "closedAt" is null) and ("filedAt" is null and "closedAt" is null) = ("recordsUntil" is null));`);
    this.addSql(`alter table "ofac_report" add constraint "CHK_ofac_report_kind" check ("kind" in ('blocked_initial', 'blocked_annual', 'unblocking', 'rejected', 'information_letter'));`);

    this.addSql(`alter table "sanctions_rejection" add constraint "FK_sanctions_rejection_case" foreign key ("caseId") references "sanctions_case" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "sanctions_rejection" add constraint "FK_sanctions_rejection_report" foreign key ("reportId") references "ofac_report" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "sanctions_rejection" add constraint "CHK_sanctions_rejection_value" check ("valueMicroUsd" >= 0);`);
    this.addSql(`alter table "sanctions_rejection" add constraint "CHK_sanctions_rejection_kind" check ("kind" in ('top_up', 'relay', 'payout_pin', 'withdrawal_relay'));`);

    this.addSql(`alter table "member" add constraint "member_organizationId_fk" foreign key ("organizationId") references "organization" ("id") on delete cascade;`);
    this.addSql(`alter table "member" add constraint "member_userId_fk" foreign key ("userId") references "user" ("id") on delete cascade;`);

    this.addSql(`alter table "member_access" add constraint "FK_member_access_member" foreign key ("memberId") references "member" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "member_access" add constraint "FK_member_access_project" foreign key ("projectId") references "project" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "machine_price_card" add constraint "FK_machine_price_card_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_price_card" add constraint "FK_machine_price_card_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_price_card" add constraint "FK_machine_price_card_created_by" foreign key ("createdBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "machine_price_card" add constraint "CHK_machine_price_card_version" check ("version" > 0);`);
    this.addSql(`alter table "machine_price_card" add constraint "CHK_machine_price_card_interruptible" check ("interruptibleBasisPoints" between 1 and 10000);`);
    this.addSql(`alter table "machine_price_card" add constraint "CHK_machine_price_card_gpu_rate" check (("gpuCount" > 0 and "gpuHourMicroUsd" > 0) or ("gpuCount" = 0 and "gpuHourMicroUsd" = 0));`);
    this.addSql(`alter table "machine_price_card" add constraint "CHK_machine_price_card_rates" check ("vcpuHourMicroUsd" > 0 and "memoryGibHourMicroUsd" > 0 and "diskGibMonthMicroUsd" > 0 and "vcpu" > 0 and "memoryGib" > 0 and "gpuCount" >= 0);`);
    this.addSql(`create or replace function "machine_price_card_machine_price_card_immutable_fn"() returns trigger as \$\$ begin raise exception 'Machine price cards are immutable.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "machine_price_card_immutable" BEFORE UPDATE OR DELETE on "machine_price_card" for each ROW execute function "machine_price_card_machine_price_card_immutable_fn"();`);

    this.addSql(`alter table "machine_listing" add constraint "FK_machine_listing_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_listing" add constraint "FK_machine_listing_current_price_card" foreign key ("currentPriceCardId") references "machine_price_card" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_listing" add constraint "CHK_machine_listing_visibility" check ("visibility" in ('private', 'public'));`);
    this.addSql(`alter table "machine_listing" add constraint "CHK_machine_listing_traffic_cap" check ("monthlyTrafficCapGb" is null or "monthlyTrafficCapGb" > 0);`);
    this.addSql(`alter table "machine_listing" add constraint "CHK_machine_listing_priced" check ("visibility" = 'private' or "currentPriceCardId" is not null);`);

    this.addSql(`alter table "invitation" add constraint "invitation_organizationId_fk" foreign key ("organizationId") references "organization" ("id") on delete cascade;`);
    this.addSql(`alter table "invitation" add constraint "invitation_inviterId_fk" foreign key ("inviterId") references "user" ("id") on delete cascade;`);

    this.addSql(`alter table "git_provider" add constraint "FK_git_provider_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "git_provider" add constraint "FK_git_provider_created_by" foreign key ("createdBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "git_provider" add constraint "CHK_git_provider_tokens" check (("encryptedTokens" is null) = ("tokensExpireAt" is null));`);
    this.addSql(`alter table "git_provider" add constraint "CHK_git_provider_type" check ("type" in ('github', 'gitlab', 'gitea', 'bitbucket'));`);

    this.addSql(`alter table "environment" add constraint "FK_environment_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "environment" add constraint "FK_environment_project" foreign key ("projectId") references "project" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "environment" add constraint "FK_environment_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "environment" add constraint "FK_environment_created_by" foreign key ("createdBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "environment" add constraint "CHK_environment_deploy_target" check ("deployTarget" in ('auto', 'machine') and ("deployTarget" = 'machine') = ("machineId" is not null));`);

    this.addSql(`alter table "customer_refund" add constraint "FK_customer_refund_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "customer_refund" add constraint "FK_customer_refund_requested_by" foreign key ("requestedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "customer_refund" add constraint "CHK_customer_refund_paid" check (("paidAt" is not null) = ("status" = 'paid'));`);
    this.addSql(`alter table "customer_refund" add constraint "CHK_customer_refund_amounts" check ("amountMicroUsd" > 0 and "hostReductionMicroUsd" >= 0 and "marginMicroUsd" >= 0 and "hostReductionMicroUsd" + "marginMicroUsd" = "amountMicroUsd" and "unbilledMicroUsd" >= 0 and "unbilledMicroUsd" <= "amountMicroUsd");`);
    this.addSql(`alter table "customer_refund" add constraint "CHK_customer_refund_status" check ("status" in ('awaiting_treasury', 'paid', 'blocked', 'cancelled'));`);
    this.addSql(`alter table "customer_refund" add constraint "CHK_customer_refund_remedy" check ("remedy" in ('refund', 'credit'));`);
    this.addSql(`alter table "customer_refund" add constraint "CHK_customer_refund_reason" check ("reason" in ('failed_supply', 'metering_error', 'goodwill', 'fraud_victim', 'consumer_withdrawal'));`);

    this.addSql(`alter table "consumption_tax_remittance" add constraint "FK_consumption_tax_remittance_recorded_by" foreign key ("recordedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "consumption_tax_remittance" add constraint "FK_consumption_tax_remittance_reverses" foreign key ("reversesRemittanceId") references "consumption_tax_remittance" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "consumption_tax_remittance" add constraint "CHK_consumption_tax_remittance_amount" check ("amountMicroUsd" > 0);`);
    this.addSql(`alter table "consumption_tax_remittance" add constraint "CHK_consumption_tax_remittance_quarter" check ("quarter" ~ '^[0-9]{4}-Q[1-4]\$');`);
    this.addSql(`create or replace function "consumption_tax_remittance_consumption_tax_insert_only_fn"() returns trigger as \$\$ begin if TG_OP = 'UPDATE' and NEW."recordedByUserId" is null
			and to_jsonb(NEW) - 'recordedByUserId' = to_jsonb(OLD) - 'recordedByUserId' then
			return NEW; 		end if; 		raise exception 'Consumption tax filings and remittances are insert-only; a remittance is undone by a reversing row.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "consumption_tax_insert_only" BEFORE UPDATE OR DELETE on "consumption_tax_remittance" for each ROW execute function "consumption_tax_remittance_consumption_tax_insert_only_fn"();`);

    this.addSql(`alter table "consumption_tax_filing" add constraint "FK_consumption_tax_filing_filed_by" foreign key ("filedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "consumption_tax_filing" add constraint "CHK_consumption_tax_filing_quarter" check ("quarter" ~ '^[0-9]{4}-Q[1-4]\$');`);
    this.addSql(`create or replace function "consumption_tax_filing_consumption_tax_insert_only_fn"() returns trigger as \$\$ begin if TG_OP = 'UPDATE' and NEW."filedByUserId" is null
			and to_jsonb(NEW) - 'filedByUserId' = to_jsonb(OLD) - 'filedByUserId' then
			return NEW; 		end if; 		raise exception 'Consumption tax filings and remittances are insert-only; a remittance is undone by a reversing row.'
			using errcode = 'integrity_constraint_violation'; end; \$\$ language plpgsql;`);
    this.addSql(`create trigger "consumption_tax_insert_only" BEFORE UPDATE OR DELETE on "consumption_tax_filing" for each ROW execute function "consumption_tax_filing_consumption_tax_insert_only_fn"();`);

    this.addSql(`alter table "blocked_property_batch" add constraint "FK_blocked_property_batch_case" foreign key ("caseId") references "sanctions_case" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "blocked_property_batch" add constraint "FK_blocked_property_batch_built_by" foreign key ("builtByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "blocked_property_batch" add constraint "CHK_blocked_property_batch_executed" check (("executedAt" is null) = ("executedTxHash" is null));`);
    this.addSql(`alter table "blocked_property_batch" add constraint "CHK_blocked_property_batch_amounts" check ("earningsMicroUsd" >= 0 and "unpostedMicroUsd" >= 0 and "earningsMicroUsd" + "unpostedMicroUsd" > 0);`);
    this.addSql(`alter table "blocked_property_batch" add constraint "CHK_blocked_property_batch_kind" check ("kind" in ('transfer', 'release'));`);

    this.addSql(`alter table "auto_top_up" add constraint "FK_auto_top_up_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "auto_top_up" add constraint "FK_auto_top_up_enabled_by_user" foreign key ("enabledByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "auto_top_up" add constraint "CHK_auto_top_up_threshold" check ("thresholdMicroUsd" is null or "thresholdMicroUsd" > 0);`);
    this.addSql(`alter table "auto_top_up" add constraint "CHK_auto_top_up_failure" check ("failure" in ('allowance_too_low', 'balance_too_low', 'no_deposit_room', 'payer_sanctioned', 'relay_fee_above_cap', 'reverted', 'transaction_failed'));`);

    this.addSql(`alter table "account" add constraint "account_user_id_fk" foreign key ("userId") references "user" ("id") on delete cascade;`);

    this.addSql(`alter table "abuse_case" add constraint "FK_abuse_case_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_case" add constraint "FK_abuse_case_resolved_by" foreign key ("resolvedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_case" add constraint "FK_abuse_case_reviewed_by" foreign key ("reviewedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_case" add constraint "CHK_abuse_case_proposed_action" check ("proposedAction" is null or "proposedAction" in ('disable_preview', 'tighten_caps', 'block_egress', 'pause_sandbox', 'terminate_sandbox', 'suspend_organization', 'refer'));`);
    this.addSql(`alter table "abuse_case" add constraint "CHK_abuse_case_status" check ("status" in ('observed', 'throttled', 'suspension_proposed', 'suspended', 'resolved'));`);

    this.addSql(`alter table "abuse_report" add constraint "FK_abuse_report_reporter_user" foreign key ("reporterUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_report" add constraint "FK_abuse_report_case" foreign key ("abuseCaseId") references "abuse_case" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_report" add constraint "FK_abuse_report_decided_by" foreign key ("decidedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_report" add constraint "CHK_abuse_report_status" check ("status" in ('received', 'acknowledged', 'matched', 'unmatched', 'in_review', 'actioned', 'no_action', 'referred', 'appealed', 'closed'));`);
    this.addSql(`alter table "abuse_report" add constraint "CHK_abuse_report_isp_outcome" check ("ispOutcome" is null or "ispOutcome" in ('not_snapflow', 'attributed', 'manual_review', 'records_incomplete'));`);
    this.addSql(`alter table "abuse_report" add constraint "CHK_abuse_report_category" check ("category" in ('phishing', 'malware', 'csam', 'non_consensual_imagery', 'copyright', 'trademark', 'network_abuse', 'threat_to_life', 'other'));`);
    this.addSql(`alter table "abuse_report" add constraint "CHK_abuse_report_reporter_type" check ("reporterType" in ('public', 'host', 'user'));`);

    this.addSql(`alter table "abuse_evidence" add constraint "FK_abuse_evidence_case" foreign key ("abuseCaseId") references "abuse_case" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "abuse_evidence" add constraint "CHK_abuse_evidence_kind" check ("kind" in ('sandbox_snapshot', 'connection_records', 'preview_capture'));`);

    this.addSql(`alter table "abuse_case_action" add constraint "FK_abuse_case_action_case" foreign key ("abuseCaseId") references "abuse_case" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "abuse_case_action" add constraint "FK_abuse_case_action_actor" foreign key ("actorId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_case_action" add constraint "CHK_abuse_case_action_action" check ("action" in ('disable_preview', 'tighten_caps', 'block_egress', 'pause_sandbox', 'terminate_sandbox', 'suspend_organization', 'refer'));`);

    this.addSql(`alter table "abuse_appeal" add constraint "FK_abuse_appeal_case" foreign key ("abuseCaseId") references "abuse_case" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "abuse_appeal" add constraint "FK_abuse_appeal_submitted_by" foreign key ("submittedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_appeal" add constraint "FK_abuse_appeal_decided_by" foreign key ("decidedBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "abuse_appeal" add constraint "CHK_abuse_appeal_decision" check ("decision" is null or "decision" in ('granted', 'rejected'));`);

    this.addSql(`alter table "verification_review" add constraint "FK_verification_review_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "verification_review" add constraint "CHK_verification_review_resolution" check (("state" = 'open') = ("resolvedAt" is null));`);
    this.addSql(`alter table "verification_review" add constraint "CHK_verification_review_state" check ("state" in ('open', 'cleared', 'forfeited', 'delisted'));`);
    this.addSql(`alter table "verification_review" add constraint "CHK_verification_review_kind" check ("kind" in ('spot_check_failed', 'fingerprint_conflict', 'benchmark_regression', 'network_meter_inflated', 'banned_hardware_enrollment', 'banned_hardware_reported'));`);

    this.addSql(`alter table "banned_hardware" add constraint "FK_banned_hardware_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "banned_hardware" add constraint "FK_banned_hardware_abuse_case" foreign key ("abuseCaseId") references "abuse_case" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "banned_hardware" add constraint "FK_banned_hardware_verification_review" foreign key ("verificationReviewId") references "verification_review" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "banned_hardware" add constraint "CHK_banned_hardware_kind" check ("kind" in ('smbios_uuid', 'board_serial', 'disk_serial', 'disk_wwid', 'gpu_uuid'));`);

    this.addSql(`alter table "volume" add constraint "FK_volume_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "volume" add constraint "FK_volume_active_machine" foreign key ("activeMachineId") references "machine" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "volume" add constraint "FK_volume_home_machine" foreign key ("homeMachineId") references "machine" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "volume" add constraint "CHK_volume_released_without_home" check ("state" <> 'released' or "homeMachineId" is null);`);

    this.addSql(`alter table "stale_volume_copy" add constraint "FK_stale_volume_copy_volume" foreign key ("volumeId") references "volume" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "stale_volume_copy" add constraint "FK_stale_volume_copy_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "service" add constraint "FK_service_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service" add constraint "FK_service_environment" foreign key ("environmentId") references "environment" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service" add constraint "FK_service_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service" add constraint "FK_service_data_volume" foreign key ("dataVolumeId") references "volume" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "service" add constraint "FK_service_created_by" foreign key ("createdBy") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "service" add constraint "CHK_service_resources" check ("cpu" > 0 and "memoryGiB" > 0 and "diskGiB" > 0 and "gpu" >= 0 and "replicas" > 0);`);
    this.addSql(`alter table "service" add constraint "CHK_service_cpu_class" check ("cpuClass" in ('shared', 'dedicated'));`);
    this.addSql(`alter table "service" add constraint "CHK_service_deploy_target_machine" check (("deployTargetOverride" = 'machine' and "machineId" is not null) or ("machineId" is null and ("deployTargetOverride" is null or "deployTargetOverride" <> 'machine')));`);
    this.addSql(`alter table "service" add constraint "CHK_service_deploy_target_override" check ("deployTargetOverride" is null or "deployTargetOverride" in ('auto', 'machine'));`);
    this.addSql(`alter table "service" add constraint "CHK_service_runtime_state" check ("runtimeState" in ('stopped', 'starting', 'running', 'unhealthy', 'unreachable', 'degraded', 'crashed', 'machine_unavailable', 'stopped_for_funds'));`);
    this.addSql(`alter table "service" add constraint "CHK_service_status" check ("status" in ('idle', 'running', 'done', 'error'));`);
    this.addSql(`alter table "service" add constraint "CHK_service_kind" check ("kind" in ('application', 'compose', 'database'));`);

    this.addSql(`alter table "suspension_stopped_service" add constraint "FK_suspension_stopped_service_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "suspension_stopped_service" add constraint "FK_suspension_stopped_service_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "suspension_stopped_service" add constraint "CHK_suspension_stopped_service_attempts" check ("restoreAttempts" >= 0);`);

    this.addSql(`alter table "service_tag" add constraint "FK_service_tag_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_tag" add constraint "FK_service_tag_tag" foreign key ("tagId") references "tag" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "service_rollout" add constraint "FK_service_rollout_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_rollout" add constraint "CHK_service_rollout_strategy" check ("strategy" in ('rolling', 'recreate'));`);
    this.addSql(`alter table "service_rollout" add constraint "CHK_service_rollout_stage" check ("stage" in ('starting', 'routed', 'restoring', 'completed', 'failed'));`);

    this.addSql(`alter table "service_request_metric" add constraint "FK_service_request_metric_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_request_metric" add constraint "CHK_service_request_metric_counts" check ("successes" >= 0 and "redirects" >= 0 and "clientErrors" >= 0 and "serverErrors" >= 0 and cardinality("latencyCounts") = 12);`);

    this.addSql(`alter table "service_redirect" add constraint "FK_service_redirect_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service_redirect" add constraint "FK_service_redirect_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "service_reachability" add constraint "FK_service_reachability_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "service_patch" add constraint "FK_service_patch_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service_patch" add constraint "FK_service_patch_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_patch" add constraint "CHK_service_patch_type" check ("type" in ('create', 'update', 'delete'));`);

    this.addSql(`alter table "service_mount" add constraint "FK_service_mount_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service_mount" add constraint "FK_service_mount_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_mount" add constraint "CHK_service_mount_source" check (("type" = 'volume' and "volumeName" is not null) or ("type" = 'file' and "filePath" is not null));`);
    this.addSql(`alter table "service_mount" add constraint "CHK_service_mount_type" check ("type" in ('volume', 'file'));`);

    this.addSql(`alter table "service_maintenance" add constraint "FK_service_maintenance_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_maintenance" add constraint "FK_service_maintenance_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);

    this.addSql(`alter table "service_basic_auth" add constraint "FK_service_basic_auth_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service_basic_auth" add constraint "FK_service_basic_auth_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "service_backup" add constraint "FK_service_backup_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service_backup" add constraint "FK_service_backup_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_backup" add constraint "FK_service_backup_destination" foreign key ("destinationId") references "destination" ("id") on update no action on delete no action;`);
    this.addSql(`alter table "service_backup" add constraint "CHK_service_backup_compose_service" check (("serviceName" is null) = ("engine" is null) and ("serviceName" is not null or ("databaseUser" is null and "encryptedDatabasePassword" is null)));`);
    this.addSql(`alter table "service_backup" add constraint "CHK_service_backup_engine" check ("engine" is null or "engine" in ('postgres', 'mysql', 'mariadb', 'mongo', 'redis', 'libsql'));`);

    this.addSql(`alter table "schedule" add constraint "FK_schedule_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "schedule" add constraint "FK_schedule_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "schedule" add constraint "CHK_schedule_failures" check ("consecutiveFailures" >= 0 and ("consecutiveFailures" > 0) = ("failingSince" is not null));`);
    this.addSql(`alter table "schedule" add constraint "CHK_schedule_shell" check ("shell" in ('bash', 'sh'));`);

    this.addSql(`alter table "preview_deployment" add constraint "FK_preview_deployment_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "preview_deployment" add constraint "FK_preview_deployment_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "preview_deployment" add constraint "FK_preview_deployment_git_provider" foreign key ("gitProviderId") references "git_provider" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "preview_deployment" add constraint "CHK_preview_deployment_status" check ("status" in ('idle', 'running', 'done', 'error'));`);

    this.addSql(`alter table "database" add constraint "FK_database_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "database" add constraint "CHK_database_sqld_node" check ("sqldNode" is null or "sqldNode" in ('primary', 'replica'));`);
    this.addSql(`alter table "database" add constraint "CHK_database_tls_certificate" check (num_nulls("tlsCertificate", "encryptedTlsKey") in (0, 2) and (not "tlsEnabled" or "tlsCertificate" is not null));`);
    this.addSql(`alter table "database" add constraint "CHK_database_pending_password" check (num_nulls("encryptedPendingPassword", "pendingPasswordAccount", "passwordChangeStartedAt") in (0, 3));`);
    this.addSql(`alter table "database" add constraint "CHK_database_pending_password_account" check ("pendingPasswordAccount" is null or "pendingPasswordAccount" in ('user', 'root'));`);
    this.addSql(`alter table "database" add constraint "CHK_database_engine" check ("engine" in ('postgres', 'mysql', 'mariadb', 'mongo', 'redis', 'libsql'));`);

    this.addSql(`alter table "compose" add constraint "FK_compose_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "compose" add constraint "FK_git_source_github_provider" foreign key ("githubProviderId") references "git_provider" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "compose" add constraint "FK_git_source_gitlab_provider" foreign key ("gitlabProviderId") references "git_provider" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "compose" add constraint "FK_git_source_bitbucket_provider" foreign key ("bitbucketProviderId") references "git_provider" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "compose" add constraint "FK_git_source_gitea_provider" foreign key ("giteaProviderId") references "git_provider" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "compose" add constraint "FK_git_source_ssh_key" foreign key ("customGitSshKeyId") references "ssh_key" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "compose" add constraint "CHK_compose_cancel_previous_deployments" check ("cancelPreviousDeployments" in ('none', 'queued', 'building'));`);
    this.addSql(`alter table "compose" add constraint "CHK_compose_trigger_type" check ("triggerType" in ('push', 'tag'));`);
    this.addSql(`alter table "compose" add constraint "CHK_compose_source_type" check ("sourceType" in ('git', 'github', 'gitlab', 'bitbucket', 'gitea', 'raw'));`);

    this.addSql(`alter table "application" add constraint "FK_application_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "application" add constraint "FK_git_source_github_provider" foreign key ("githubProviderId") references "git_provider" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "application" add constraint "FK_git_source_gitlab_provider" foreign key ("gitlabProviderId") references "git_provider" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "application" add constraint "FK_git_source_bitbucket_provider" foreign key ("bitbucketProviderId") references "git_provider" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "application" add constraint "FK_git_source_gitea_provider" foreign key ("giteaProviderId") references "git_provider" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "application" add constraint "FK_git_source_ssh_key" foreign key ("customGitSshKeyId") references "ssh_key" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "application" add constraint "CHK_application_cancel_previous_deployments" check ("cancelPreviousDeployments" in ('none', 'queued', 'building'));`);
    this.addSql(`alter table "application" add constraint "CHK_application_trigger_type" check ("triggerType" in ('push', 'tag'));`);
    this.addSql(`alter table "application" add constraint "CHK_application_build_type" check ("buildType" in ('dockerfile', 'heroku_buildpacks', 'paketo_buildpacks', 'nixpacks', 'static', 'railpack'));`);
    this.addSql(`alter table "application" add constraint "CHK_application_source_type" check ("sourceType" in ('docker', 'git', 'github', 'gitlab', 'bitbucket', 'gitea', 'dockerfile', 'drop'));`);

    this.addSql(`alter table "machine_volume_reading" add constraint "FK_machine_volume_reading_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_volume_reading" add constraint "FK_machine_volume_reading_volume" foreign key ("volumeId") references "volume" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "volume_archive" add constraint "FK_volume_archive_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "volume_archive" add constraint "FK_volume_archive_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "volume_archive" add constraint "FK_volume_archive_destination" foreign key ("destinationId") references "destination" ("id") on update no action on delete no action;`);

    this.addSql(`alter table "deployment" add constraint "FK_deployment_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "deployment" add constraint "FK_deployment_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "deployment" add constraint "FK_deployment_preview_deployment" foreign key ("previewDeploymentId") references "preview_deployment" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "deployment" add constraint "FK_deployment_service_backup" foreign key ("serviceBackupId") references "service_backup" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "deployment" add constraint "FK_deployment_volume_archive" foreign key ("volumeArchiveId") references "volume_archive" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "deployment" add constraint "FK_deployment_schedule" foreign key ("scheduleId") references "schedule" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "deployment" add constraint "FK_deployment_api_key" foreign key ("apiKeyId") references "apikey" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "deployment" add constraint "FK_deployment_rollback" foreign key ("rollbackId") references "rollback" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "deployment" add constraint "FK_deployment_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "deployment" add constraint "CHK_deployment_lease" check ("status" <> 'running' or "queueGroup" is null or ("leaseOwner" is not null and "leaseExpiresAt" is not null));`);
    this.addSql(`alter table "deployment" add constraint "CHK_deployment_queue_group" check (("queueGroup" is not null) = ("kind" in ('deploy', 'redeploy', 'rollback', 'relocate', 'preview')));`);
    this.addSql(`alter table "deployment" add constraint "CHK_deployment_trigger" check (("trigger" is not null) = ("kind" in ('deploy', 'redeploy', 'rollback', 'relocate', 'preview')) and ("trigger" is null or "trigger" in ('manual', 'api', 'deploy_webhook', 'git_provider', 'system')));`);
    this.addSql(`alter table "deployment" add constraint "CHK_deployment_owner" check (num_nonnulls("serviceId", "previewDeploymentId", "serviceBackupId", "volumeArchiveId", "scheduleId") = 1 and ("ownerKind" = 'service') = ("serviceId" is not null) and ("ownerKind" = 'preview') = ("previewDeploymentId" is not null) and ("ownerKind" = 'service_backup') = ("serviceBackupId" is not null) and ("ownerKind" = 'volume_archive') = ("volumeArchiveId" is not null) and ("ownerKind" = 'schedule') = ("scheduleId" is not null));`);
    this.addSql(`alter table "deployment" add constraint "CHK_deployment_owner_kind" check ("ownerKind" in ('service', 'preview', 'service_backup', 'volume_archive', 'schedule'));`);
    this.addSql(`alter table "deployment" add constraint "CHK_deployment_status" check ("status" in ('queued', 'running', 'done', 'error', 'cancelled'));`);
    this.addSql(`alter table "deployment" add constraint "CHK_deployment_kind" check ("kind" in ('deploy', 'redeploy', 'rollback', 'relocate', 'preview', 'backup', 'restore', 'volume_archive', 'volume_restore', 'schedule'));`);

    this.addSql(`alter table "rollback" add constraint "FK_rollback_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "rollback" add constraint "FK_rollback_service" foreign key ("serviceId") references "service" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "rollback" add constraint "FK_rollback_deployment" foreign key ("deploymentId") references "deployment" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "rollback" add constraint "CHK_rollback_version" check ("version" > 0);`);
    this.addSql(`alter table "rollback" add constraint "CHK_rollback_state" check ("state" in ('copying', 'ready', 'failed'));`);

    this.addSql(`alter table "deployment_command" add constraint "FK_deployment_command_deployment" foreign key ("deploymentId") references "deployment" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "deployment_command" add constraint "CHK_deployment_command_finished" check (("outcome" is null) = ("finishedAt" is null));`);
    this.addSql(`alter table "deployment_command" add constraint "CHK_deployment_command_outcome" check ("outcome" is null or "outcome" in ('succeeded', 'failed', 'timed_out', 'unknown'));`);
    this.addSql(`alter table "deployment_command" add constraint "CHK_deployment_command_phase" check ("phase" in ('pre_deploy', 'post_deploy'));`);

    this.addSql(`alter table "build" add constraint "FK_build_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "build" add constraint "FK_build_service" foreign key ("serviceId") references "service" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "build" add constraint "FK_build_deployment" foreign key ("deploymentId") references "deployment" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "build" add constraint "CHK_build_digest" check (("status" = 'completed') = ("digest" is not null));`);
    this.addSql(`alter table "build" add constraint "CHK_build_finished" check (("status" = 'running') = ("finishedAt" is null));`);
    this.addSql(`alter table "build" add constraint "CHK_build_status" check ("status" in ('running', 'completed', 'failed', 'cancelled'));`);
    this.addSql(`alter table "build" add constraint "CHK_build_kind" check ("kind" in ('dockerfile', 'static', 'nixpacks', 'railpack', 'heroku', 'paketo', 'files'));`);

    this.addSql(`alter table "volume_backup" add constraint "FK_volume_backup_volume" foreign key ("volumeId") references "volume" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "volume_backup" add constraint "FK_volume_backup_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);

    this.addSql(`alter table "wallet_transaction" add constraint "FK_wallet_transaction_team_wallet" foreign key ("teamWalletId") references "team_wallet" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "wallet_transaction" add constraint "FK_wallet_transaction_submitted_by_user" foreign key ("submittedByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "wallet_transaction" add constraint "CHK_wallet_transaction_recovery_owner_kind" check ("recoveryOwnerKind" is null or "recoveryOwnerKind" in ('phrase', 'wallet'));`);
    this.addSql(`alter table "wallet_transaction" add constraint "CHK_wallet_transaction_status" check ("status" in ('queued', 'sent', 'succeeded', 'failed'));`);

    this.addSql(`alter table "settlement_transaction" add constraint "FK_settlement_transaction_wallet_transaction" foreign key ("walletTransactionId") references "wallet_transaction" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "settlement_transaction" add constraint "CHK_settlement_transaction_status" check ("status" in ('pending', 'succeeded', 'reverted', 'dropped'));`);
    this.addSql(`alter table "settlement_transaction" add constraint "CHK_settlement_transaction_kind" check ("kind" in ('collection_claim', 'earnings_posting', 'earnings_reduction', 'host_withdrawal', 'payout_registration', 'deny_deposits', 'lower_posting_limit', 'wallet_transaction', 'auto_top_up', 'sweep', 'pause_escrow', 'lower_claim_limits'));`);

    this.addSql(`alter table "host_withdrawal" add constraint "FK_host_withdrawal_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "host_withdrawal" add constraint "FK_host_withdrawal_transaction" foreign key ("transactionId") references "settlement_transaction" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "host_withdrawal" add constraint "CHK_host_withdrawal_amounts" check ("amountMicroUsd" > 0 and "relayFeeMicroUsd" >= 0);`);
    this.addSql(`alter table "host_withdrawal" add constraint "CHK_host_withdrawal_source" check ("source" in ('automatic', 'self'));`);

    this.addSql(`alter table "host_payout_registration" add constraint "FK_host_payout_registration_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "host_payout_registration" add constraint "FK_host_payout_registration_transaction" foreign key ("transactionId") references "settlement_transaction" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "host_payout_registration" add constraint "CHK_host_payout_registration_status" check ("status" in ('queued', 'sent', 'succeeded', 'failed'));`);

    this.addSql(`alter table "earnings_reduction" add constraint "FK_earnings_reduction_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_reduction" add constraint "FK_earnings_reduction_customer_refund" foreign key ("customerRefundId") references "customer_refund" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_reduction" add constraint "FK_earnings_reduction_sanctions_case" foreign key ("sanctionsCaseId") references "sanctions_case" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_reduction" add constraint "FK_earnings_reduction_transaction" foreign key ("transactionId") references "settlement_transaction" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_reduction" add constraint "FK_earnings_reduction_created_by" foreign key ("createdByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "earnings_reduction" add constraint "CHK_earnings_reduction_settled" check (("settledAt" is null) = ("reducedMicroUsd" is null) and ("reducedMicroUsd" is null or ("reducedMicroUsd" >= 0 and "reducedMicroUsd" <= "amountMicroUsd")));`);
    this.addSql(`alter table "earnings_reduction" add constraint "CHK_earnings_reduction_amount" check ("amountMicroUsd" > 0);`);
    this.addSql(`alter table "earnings_reduction" add constraint "CHK_earnings_reduction_reason" check ("reason" in ('failed_supply', 'fraud', 'payment_reversed', 'metering_error', 'sanctions_block'));`);

    this.addSql(`alter table "host_offset" add constraint "FK_host_offset_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_offset" add constraint "FK_host_offset_earnings_reduction" foreign key ("earningsReductionId") references "earnings_reduction" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_offset" add constraint "FK_host_offset_customer_refund" foreign key ("customerRefundId") references "customer_refund" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_offset" add constraint "FK_host_offset_sanctions_case" foreign key ("sanctionsCaseId") references "sanctions_case" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "host_offset" add constraint "FK_host_offset_created_by" foreign key ("createdByUserId") references "user" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "host_offset" add constraint "CHK_host_offset_window" check ("expiresAt" > "createdAt");`);
    this.addSql(`alter table "host_offset" add constraint "CHK_host_offset_reason" check ("reason" in ('failed_supply', 'fraud', 'payment_reversed', 'metering_error', 'sanctions_block'));`);
    this.addSql(`alter table "host_offset" add constraint "CHK_host_offset_amounts" check ("amountMicroUsd" > 0 and "remainingMicroUsd" >= 0 and "remainingMicroUsd" <= "amountMicroUsd");`);

    this.addSql(`alter table "earnings_posting" add constraint "FK_earnings_posting_collection_run" foreign key ("collectionRunId") references "collection_run" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_posting" add constraint "FK_earnings_posting_transaction" foreign key ("transactionId") references "settlement_transaction" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_posting" add constraint "CHK_earnings_posting_posted" check (("postedAt" is not null) = ("status" = 'confirmed'));`);
    this.addSql(`alter table "earnings_posting" add constraint "CHK_earnings_posting_amounts" check ("totalMicroUsd" > 0 and "itemCount" > 0);`);
    this.addSql(`alter table "earnings_posting" add constraint "CHK_earnings_posting_status" check ("status" in ('pending', 'sent', 'confirmed', 'failed'));`);

    this.addSql(`alter table "earnings_posting_item" add constraint "FK_earnings_posting_item_posting" foreign key ("postingId") references "earnings_posting" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_posting_item" add constraint "FK_earnings_posting_item_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_posting_item" add constraint "FK_earnings_posting_item_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_posting_item" add constraint "CHK_earnings_posting_item_amount" check ("amountMicroUsd" > 0);`);

    this.addSql(`alter table "webhook_endpoint" add constraint "FK_webhook_endpoint_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "webhook_endpoint" add constraint "CHK_webhook_endpoint_secret_version" check ("secretVersion" > 0);`);
    this.addSql(`alter table "webhook_endpoint" add constraint "CHK_webhook_endpoint_failure" check (("failingSince" is null) = ("lastError" is null));`);
    this.addSql(`alter table "webhook_endpoint" add constraint "CHK_webhook_endpoint_enabled_state" check (("enabled" and "disabledReason" is null and "disabledAt" is null) or (not "enabled" and "disabledReason" is not null and "disabledAt" is not null));`);
    this.addSql(`alter table "webhook_endpoint" add constraint "CHK_webhook_endpoint_disabled_reason" check ("disabledReason" is null or "disabledReason" in ('manual', 'failing'));`);

    this.addSql(`alter table "delivery" add constraint "FK_delivery_message" foreign key ("messageId") references "delivery_message" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "delivery" add constraint "FK_delivery_endpoint" foreign key ("endpointId") references "webhook_endpoint" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "delivery" add constraint "FK_delivery_channel" foreign key ("channelId") references "notification_channel" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "delivery" add constraint "FK_delivery_user" foreign key ("userId") references "user" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "delivery" add constraint "CHK_delivery_target" check (("kind" = 'webhook') = ("endpointId" is not null) and ("kind" = 'channel') = ("channelId" is not null) and ("kind" = 'email') = ("userId" is not null));`);
    this.addSql(`alter table "delivery" add constraint "CHK_delivery_attempts" check ("attempts" >= 0);`);
    this.addSql(`alter table "delivery" add constraint "CHK_delivery_next_trigger" check ("nextTrigger" in ('scheduled', 'manual'));`);
    this.addSql(`alter table "delivery" add constraint "CHK_delivery_status" check ("status" in ('pending', 'succeeded', 'failed'));`);

    this.addSql(`alter table "delivery_attempt" add constraint "FK_delivery_attempt_delivery" foreign key ("deliveryId") references "delivery" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "delivery_attempt" add constraint "CHK_delivery_attempt_duration" check ("durationMilliseconds" >= 0);`);
    this.addSql(`alter table "delivery_attempt" add constraint "CHK_delivery_attempt_trigger" check ("trigger" in ('scheduled', 'manual'));`);

    this.addSql(`alter table "workload" add constraint "FK_workload_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload" add constraint "FK_workload_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "workload" add constraint "FK_workload_prev_machine" foreign key ("prevMachineId") references "machine" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "workload" add constraint "FK_workload_api_key" foreign key ("apiKeyId") references "apikey" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "workload" add constraint "FK_workload_pinned_machine" foreign key ("pinnedMachineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload" add constraint "FK_workload_build_info" foreign key ("buildInfoSnapshotRef") references "build_info" ("snapshotRef") on update no action on delete no action;`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_restart_count" check ("workloadRestartCount" >= 0);`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_termination" check (("terminationReason" is null) = ("terminatedAt" is null));`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_max_hourly_price" check ("maxHourlyPriceMicroUsd" is null or "maxHourlyPriceMicroUsd" >= 0);`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_placement_minimum_gpu_memory" check ("placementMinimumGpuMemoryGib" is null or "placementMinimumGpuMemoryGib" > 0);`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_placement_minimum_tier" check ("placementMinimumTier" is null or "placementMinimumTier" in ('private', 'community', 'verified', 'datacenter'));`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_placement_category" check ("placementCategory" is null or "placementCategory" in ('general', 'high_memory', 'gpu'));`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_placement_kind" check ("placementKind" in ('pinned', 'flexible'));`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_cpu_class" check ("cpuClass" in ('shared', 'dedicated'));`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_pin" check (("placementKind" = 'pinned') = ("pinnedMachineId" is not null));`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_requested_resources" check (("state" = 'resizing') = ("requestedResources" is not null));`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_spec_generation" check ("specGeneration" >= 0);`);
    this.addSql(`alter table "workload" add constraint "CHK_workload_runtime_assignment" check ("runtimeLifecycle" is null or ("machineId" is not null and "runtimeSpecDigest" is not null));`);
    this.addSql(`alter table "workload" add constraint "workload_backupErrorCode_check" check ("backupErrorCode" in ('none', 'invalid_request', 'stale_assignment', 'not_found', 'image_invalid', 'image_unavailable', 'snapshot_corrupt', 'platform_bundle_fetch_failed', 'platform_bundle_mount_failed', 'platform_component_not_found', 'platform_component_not_executable', 'guest_authentication_failed', 'runtime_unavailable', 'guest_not_ready', 'guest_storage_exhausted', 'host_io_failed', 'runtime_missing', 'insufficient_capacity', 'cancelled', 'deadline_exceeded', 'unknown', 'machine_busy', 'snapshot_incompatible', 'restore_failed', 'workload_save_failed', 'command_failed', 'command_timed_out', 'object_too_large', 'object_corrupt', 'build_failed', 'build_timed_out', 'build_source_unavailable'));`);

    this.addSql(`alter table "sandbox" add constraint "FK_sandbox_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "sandbox" add constraint "FK_sandbox_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "sandbox" add constraint "FK_sandbox_environment" foreign key ("environmentId") references "environment" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "sandbox" add constraint "CHK_sandbox_environment_network" check (not "joinEnvironmentNetwork" or "environmentId" is not null);`);

    this.addSql(`alter table "sandbox_fork" add constraint "sandbox_fork_parentId_fk" foreign key ("parentId") references "sandbox" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "sandbox_fork" add constraint "sandbox_fork_childId_fk" foreign key ("childId") references "sandbox" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "domain" add constraint "FK_domain_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "domain" add constraint "FK_domain_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "domain" add constraint "FK_domain_preview_deployment" foreign key ("previewDeploymentId") references "preview_deployment" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "domain" add constraint "FK_domain_sandbox" foreign key ("sandboxId") references "sandbox" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "domain" add constraint "CHK_domain_port" check ("port" >= 1 and "port" <= 65535);`);
    this.addSql(`alter table "domain" add constraint "CHK_domain_verification_state" check ("verificationState" in ('pending', 'validating', 'active', 'failed'));`);
    this.addSql(`alter table "domain" add constraint "CHK_domain_certificate_type" check ("certificateType" in ('platform', 'custom_hostname'));`);
    this.addSql(`alter table "domain" add constraint "CHK_domain_owner" check (("ownerKind" = 'service' and "serviceId" is not null and "previewDeploymentId" is null and "sandboxId" is null) or ("ownerKind" = 'preview' and "previewDeploymentId" is not null and "serviceId" is null and "sandboxId" is null) or ("ownerKind" = 'sandbox' and "sandboxId" is not null and "serviceId" is null and "previewDeploymentId" is null));`);

    this.addSql(`alter table "machine_spot_check" add constraint "FK_machine_spot_check_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_spot_check" add constraint "FK_machine_spot_check_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_spot_check" add constraint "CHK_machine_spot_check_state" check ("state" in ('scheduled', 'running', 'passed', 'failed', 'aborted'));`);

    this.addSql(`alter table "exposure" add constraint "FK_exposure_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "exposure" add constraint "FK_exposure_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "exposure" add constraint "FK_exposure_public_port_reservation" foreign key ("publicPortReservationId") references "public_port_reservation" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_observed_state" check ("observedState" IN ('pending', 'active', 'degraded', 'failed', 'deleting', 'deleted'));`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_desired_state" check ("desiredState" IN ('active', 'disabled', 'deleting', 'deleted'));`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_service_route" check (
		(("domainId" IS NULL AND "domainRoute" IS NULL)
			OR ("domainId" IS NOT NULL AND "domainRoute" IS NOT NULL AND "kind" = 'http' AND "ownerKind" IN ('service', 'preview', 'sandbox')))
		AND ("publicPortReservationId" IS NULL
			OR ("kind" IN ('tcp', 'udp') AND "ownerKind" = 'service'))
	);`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_owner" check (
		("ownerKind" = 'sandbox' AND "sandboxId" IS NOT NULL AND "serviceId" IS NULL AND "previewDeploymentId" IS NULL)
		OR ("ownerKind" = 'service' AND "sandboxId" IS NULL AND "serviceId" IS NOT NULL AND "previewDeploymentId" IS NULL)
		OR ("ownerKind" = 'preview' AND "sandboxId" IS NULL AND "serviceId" IS NULL AND "previewDeploymentId" IS NOT NULL)
		OR ("ownerKind" = 'spot_check' AND "sandboxId" IS NULL AND "serviceId" IS NULL AND "previewDeploymentId" IS NULL)
	);`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_target" check (
		("kind" = 'system' AND "systemService" = 'logs' AND "targetHost" = 'machine-logs' AND (("desiredState" = 'active' AND "targetReference" IS NOT NULL) OR ("desiredState" <> 'active' AND "targetReference" IS NULL)))
		OR ("kind" = 'system' AND "systemService" = 'ssh' AND "targetHost" = 'machine-ssh-gateway' AND "targetReference" IS NULL)
		OR (NOT ("kind" = 'system' AND "systemService" IN ('logs', 'ssh')) AND "targetHost" = 'runtime' AND "targetReference" IS NULL)
	);`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_system_lease" check (
		("kind" = 'system' AND (("desiredState" = 'active' AND "systemRequestedUntil" IS NOT NULL) OR ("desiredState" <> 'active' AND "systemRequestedUntil" IS NULL)))
		OR ("kind" <> 'system' AND "systemRequestedUntil" IS NULL)
	);`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_system_service" check (
		("kind" = 'system' AND "systemService" IN ('toolbox', 'logs', 'terminal', 'desktop', 'ssh'))
		OR ("kind" <> 'system' AND "systemService" IS NULL)
	);`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_target_port" check ("targetPort" >= 1 and "targetPort" <= 65535);`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_visibility" check (
		("kind" IN ('http', 'system') AND "visibility" IN ('public', 'protected'))
		OR ("kind" IN ('tcp', 'udp') AND "visibility" IS NULL)
	);`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_kind_protocol" check (
		("kind" = 'http' AND "protocol" = 'http')
		OR ("kind" = 'tcp' AND "protocol" = 'tcp')
		OR ("kind" = 'udp' AND "protocol" = 'udp')
		OR "kind" = 'system'
	);`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_protocol" check ("protocol" IN ('http', 'tcp', 'udp'));`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_kind" check ("kind" IN ('http', 'tcp', 'udp', 'system'));`);
    this.addSql(`alter table "exposure" add constraint "CHK_exposure_generation" check ("generation" > 0);`);

    this.addSql(`alter table "public_port_reservation" add constraint "FK_public_port_reservation_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "public_port_reservation" add constraint "FK_public_port_reservation_exposure" foreign key ("exposureId") references "exposure" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "public_port_reservation" add constraint "CHK_public_port_reservation_port" check ("port" >= 1 and "port" <= 65535);`);
    this.addSql(`alter table "public_port_reservation" add constraint "CHK_public_port_reservation_protocol" check ("protocol" IN ('tcp', 'udp'));`);

    this.addSql(`alter table "service_port" add constraint "FK_service_port_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "service_port" add constraint "FK_service_port_service" foreign key ("serviceId") references "service" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_port" add constraint "FK_service_port_reservation" foreign key ("reservationId") references "public_port_reservation" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "service_port" add constraint "CHK_service_port_target_port" check ("targetPort" >= 1 and "targetPort" <= 65535);`);
    this.addSql(`alter table "service_port" add constraint "CHK_service_port_protocol" check ("protocol" in ('tcp', 'udp'));`);

    this.addSql(`alter table "exposure_reconciliation" add constraint "FK_exposure_reconciliation_exposure" foreign key ("exposureId") references "exposure" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "exposure_reconciliation" add constraint "CHK_exposure_reconciliation_claim" check (("claimToken" is null) = ("claimExpiresAt" is null));`);
    this.addSql(`alter table "exposure_reconciliation" add constraint "CHK_exposure_reconciliation_attempt" check ("attempt" >= 0);`);
    this.addSql(`alter table "exposure_reconciliation" add constraint "CHK_exposure_reconciliation_generation" check ("requestedGeneration" > 0);`);

    this.addSql(`alter table "workload_connection_record" add constraint "CHK_workload_connection_record_workload_kind" check ("workloadKind" in ('workload', 'builder'));`);
    this.addSql(`alter table "workload_connection_record" add constraint "CHK_workload_connection_record_protocol" check ("protocol" in ('tcp', 'udp', 'icmp'));`);

    this.addSql(`alter table "workload_last_activity" add constraint "FK_workload_last_activity_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "workload_metric_sample" add constraint "FK_workload_metric_sample_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "workload_metric_sample" add constraint "CHK_workload_metric_sample_counters" check ("cpuUsageMicros" >= 0 and "memoryBytes" >= 0 and "memoryLimitBytes" >= 0 and "blockReadBytes" >= 0 and "blockWriteBytes" >= 0 and "networkRxBytes" >= 0 and "networkTxBytes" >= 0 and "pids" >= 0);`);

    this.addSql(`alter table "workload_observed_status" add constraint "FK_workload_observed_status_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "workload_observed_status" add constraint "FK_workload_observed_status_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "workload_observed_status" add constraint "CHK_workload_observed_status_generations" check ("assignmentGeneration" > 0 and "observedSpecGeneration" >= 0);`);

    this.addSql(`alter table "workload_placement" add constraint "FK_workload_placement_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "workload_placement" add constraint "FK_workload_placement_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_placement" add constraint "CHK_workload_placement_kind" check ("placementKind" in ('pinned', 'flexible'));`);
    this.addSql(`alter table "workload_placement" add constraint "CHK_workload_placement_generation" check ("assignmentGeneration" > 0);`);
    this.addSql(`alter table "workload_placement" add constraint "CHK_workload_placement_locality" check ("locality" is null or "locality" in ('prepared', 'present', 'remote'));`);

    this.addSql(`alter table "ssh_access" add constraint "ssh_access_sandboxId_fk" foreign key ("sandboxId") references "sandbox" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "ssh_access" add constraint "FK_ssh_access_placement" foreign key ("placementId") references "workload_placement" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "ssh_access" add constraint "FK_ssh_access_user" foreign key ("userId") references "user" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "ssh_access" add constraint "CHK_ssh_access_credential_type" check ("credentialType" in ('session', 'api-key'));`);

    this.addSql(`alter table "secret_delivery_event" add constraint "FK_secret_delivery_event_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "secret_delivery_event" add constraint "FK_secret_delivery_event_placement" foreign key ("placementId") references "workload_placement" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "secret_delivery_event" add constraint "FK_secret_delivery_event_session" foreign key ("machineSessionId") references "machine_session" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "secret_delivery_event" add constraint "FK_secret_delivery_event_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "secret_delivery_event" add constraint "CHK_secret_delivery_event_outcome" check ("outcome" in ('delivered', 'rejected_revoked', 'rejected_missing'));`);

    this.addSql(`alter table "placement_price" add constraint "FK_placement_price_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_price" add constraint "FK_placement_price_placement" foreign key ("placementId") references "workload_placement" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_price" add constraint "FK_placement_price_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_price" add constraint "FK_placement_price_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_price" add constraint "FK_placement_price_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_price" add constraint "FK_placement_price_price_card" foreign key ("priceCardId") references "machine_price_card" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_price" add constraint "FK_placement_price_price_increase_card" foreign key ("priceIncreaseCardId") references "machine_price_card" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_shape" check ("cpu" >= 0 and "memoryGib" >= 0 and "diskGib" >= 0 and "gpu" >= 0);`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_cpu_class" check ("cpuClass" in ('shared', 'dedicated'));`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_placement_kind" check ("placementKind" in ('pinned', 'flexible'));`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_reprice_attempts" check ("repriceAttempts" >= 0);`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_increase" check (("priceIncreaseAt" is null) = ("priceIncreaseCardId" is null));`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_end_reason" check ("endReason" is null or "endReason" in ('repriced', 'resized', 'moved', 'reassigned', 'archived', 'destroyed', 'released'));`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_end" check (("endedAt" is null) = ("endReason" is null));`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_rates" check ("supplyVcpuHourMicroUsd" >= 0 and "supplyVcpuHourMicroUsd" <= "priceVcpuHourMicroUsd" and "supplyMemoryGibHourMicroUsd" >= 0 and "supplyMemoryGibHourMicroUsd" <= "priceMemoryGibHourMicroUsd" and "supplyGpuHourMicroUsd" >= 0 and "supplyGpuHourMicroUsd" <= "priceGpuHourMicroUsd" and "supplyDiskGibMonthMicroUsd" >= 0 and "supplyDiskGibMonthMicroUsd" <= "priceDiskGibMonthMicroUsd");`);
    this.addSql(`alter table "placement_price" add constraint "CHK_placement_price_parties" check ("customerOrganizationId" <> "hostOrganizationId");`);

    this.addSql(`alter table "workload_billable_usage" add constraint "FK_workload_billable_usage_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_billable_usage" add constraint "FK_workload_billable_usage_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_billable_usage" add constraint "FK_workload_billable_usage_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_billable_usage" add constraint "FK_workload_billable_usage_placement" foreign key ("placementId") references "workload_placement" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_billable_usage" add constraint "FK_workload_billable_usage_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_billable_usage" add constraint "FK_workload_billable_usage_price" foreign key ("placementPriceId") references "placement_price" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_billable_usage" add constraint "CHK_workload_billable_usage_evidence_status" check ("evidenceStatus" in ('pending', 'corroborated'));`);
    this.addSql(`alter table "workload_billable_usage" add constraint "CHK_workload_billable_usage_amounts" check ("durationMillis" > 0 and cpu >= 0 and "memoryGiB" >= 0 and "diskGiB" >= 0 and gpu >= 0 and "priceMicroUsd" > 0 and "vcpuMillis" >= 0 and "memoryGibMillis" >= 0 and "gpuMillis" >= 0 and "runningDiskGibMillis" >= 0 and "stoppedDiskGibMillis" >= 0 and "supplyCostMicroUsd" >= 0 and "supplyCostMicroUsd" <= "priceMicroUsd");`);
    this.addSql(`alter table "workload_billable_usage" add constraint "CHK_workload_billable_usage_generation" check ("assignmentGeneration" > 0);`);
    this.addSql(`alter table "workload_billable_usage" add constraint "CHK_workload_billable_usage_window" check ("endAt" >= "startAt");`);

    this.addSql(`alter table "placement_billing_authorization" add constraint "FK_placement_billing_authorization_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_billing_authorization" add constraint "FK_placement_billing_authorization_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_billing_authorization" add constraint "FK_placement_billing_authorization_price" foreign key ("placementPriceId") references "placement_price" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "placement_billing_authorization" add constraint "CHK_placement_billing_authorization_amounts" check ("estimatedHourlyMicroUsd" >= 0);`);

    this.addSql(`alter table "payment_channel_charge" add constraint "FK_payment_channel_charge_channel" foreign key ("paymentChannelId") references "payment_channel" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "payment_channel_charge" add constraint "FK_payment_channel_charge_placement_price" foreign key ("placementPriceId") references "placement_price" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "payment_channel_charge" add constraint "FK_payment_channel_charge_volume" foreign key ("volumeId") references "volume" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "payment_channel_charge" add constraint "FK_payment_channel_charge_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "payment_channel_charge" add constraint "FK_payment_channel_charge_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "payment_channel_charge" add constraint "CHK_payment_channel_charge_posting_held" check ("postingHeldReason" is null or "postingHeldReason" in ('no_payout_pin', 'sanctions_case', 'tax_form_required'));`);
    this.addSql(`alter table "payment_channel_charge" add constraint "CHK_payment_channel_charge_refunds" check ("refundedMicroUsd" >= 0 and "refundedMicroUsd" <= "collectedMicroUsd" and "supplyReleasedMicroUsd" >= 0 and "reclaimedMicroUsd" >= 0 and "reclaimedMicroUsd" <= "postedMicroUsd");`);
    this.addSql(`alter table "payment_channel_charge" add constraint "CHK_payment_channel_charge_amounts" check ("supplyCostMicroUsd" >= 0 and "collectedMicroUsd" >= 0 and "writtenOffMicroUsd" >= 0 and "postedMicroUsd" >= 0 and "collectedMicroUsd" + "writtenOffMicroUsd" <= greatest("priceMicroUsd", 0) and "postedMicroUsd" <= least("supplyCostMicroUsd", "collectedMicroUsd") and "supplyCostMicroUsd" <= greatest("priceMicroUsd", 0) and ("priceMicroUsd" >= 0 or "kind" = 'platform_service'));`);
    this.addSql(`alter table "payment_channel_charge" add constraint "CHK_payment_channel_charge_host" check (case when "kind" in ('compute', 'volume') then num_nulls("machineId", "hostOrganizationId", "hostAddress") = 0 else num_nonnulls("machineId", "hostOrganizationId", "hostAddress") = 0 and "supplyCostMicroUsd" = 0 end);`);
    this.addSql(`alter table "payment_channel_charge" add constraint "CHK_payment_channel_charge_source" check (case "kind" when 'compute' then "placementPriceId" is not null and "workloadId" is not null and "volumeId" is null when 'volume' then "volumeId" is not null and "placementPriceId" is null and "workloadId" is null else num_nonnulls("placementPriceId", "workloadId", "volumeId") = 0 end);`);
    this.addSql(`alter table "payment_channel_charge" add constraint "CHK_payment_channel_charge_kind" check ("kind" in ('compute', 'volume', 'storage', 'platform_service'));`);

    this.addSql(`alter table "volume_usage_period" add constraint "FK_volume_usage_period_volume" foreign key ("volumeId") references "volume" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "volume_usage_period" add constraint "FK_volume_usage_period_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "volume_usage_period" add constraint "FK_volume_usage_period_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "volume_usage_period" add constraint "FK_volume_usage_period_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "volume_usage_period" add constraint "FK_volume_usage_period_price_card" foreign key ("priceCardId") references "machine_price_card" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "volume_usage_period" add constraint "FK_volume_usage_period_payment_channel_charge" foreign key ("paymentChannelChargeId") references "payment_channel_charge" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "volume_usage_period" add constraint "CHK_volume_usage_period_reconcile" check ("nextReconcileAt" is null or "endAt" is not null);`);
    this.addSql(`alter table "volume_usage_period" add constraint "CHK_volume_usage_period_rates" check ("supplyDiskGibMonthMicroUsd" >= 0 and "supplyDiskGibMonthMicroUsd" <= "priceDiskGibMonthMicroUsd");`);
    this.addSql(`alter table "volume_usage_period" add constraint "CHK_volume_usage_period_size" check ("sizeGiB" > 0);`);
    this.addSql(`alter table "volume_usage_period" add constraint "CHK_volume_usage_period_window" check ("endAt" is null or "endAt" > "startAt");`);

    this.addSql(`alter table "earnings_allocation" add constraint "FK_earnings_allocation_posting_item" foreign key ("postingItemId") references "earnings_posting_item" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_allocation" add constraint "FK_earnings_allocation_charge" foreign key ("chargeId") references "payment_channel_charge" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "earnings_allocation" add constraint "CHK_earnings_allocation_amount" check ("amountMicroUsd" > 0);`);

    this.addSql(`alter table "customer_refund_line" add constraint "FK_customer_refund_line_refund" foreign key ("customerRefundId") references "customer_refund" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "customer_refund_line" add constraint "FK_customer_refund_line_charge" foreign key ("chargeId") references "payment_channel_charge" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "customer_refund_line" add constraint "FK_customer_refund_line_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "customer_refund_line" add constraint "CHK_customer_refund_line_host" check (num_nulls("hostOrganizationId", "hostAddress") in (0, 2) and ("hostAddress" is not null or "supplyReleasedMicroUsd" + "reclaimedMicroUsd" = 0));`);
    this.addSql(`alter table "customer_refund_line" add constraint "CHK_customer_refund_line_amounts" check ("amountMicroUsd" > 0 and "supplyReleasedMicroUsd" >= 0 and "reclaimedMicroUsd" >= 0 and "supplyReleasedMicroUsd" + "reclaimedMicroUsd" <= "amountMicroUsd");`);

    this.addSql(`alter table "billing_line_item" add constraint "FK_billing_line_item_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "billing_line_item" add constraint "FK_billing_line_item_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "billing_line_item" add constraint "FK_billing_line_item_price" foreign key ("placementPriceId") references "placement_price" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "billing_line_item" add constraint "CHK_billing_line_beneficiary_kind" check ("beneficiaryKind" in ('host_organization'));`);
    this.addSql(`alter table "billing_line_item" add constraint "CHK_billing_line_customer" check (("customerType" is null) = ("customerCountry" is null) and "customerType" in ('consumer', 'business'));`);
    this.addSql(`alter table "billing_line_item" add constraint "CHK_billing_line_tax" check (("taxCountry" is null) = ("taxRateBasisPoints" is null) and "taxRateBasisPoints" >= 0);`);
    this.addSql(`alter table "billing_line_item" add constraint "CHK_billing_line_split" check ("supplyCostMicroUsd" >= 0 and "supplyCostMicroUsd" <= "amountMicroUsd");`);
    this.addSql(`alter table "billing_line_item" add constraint "CHK_billing_line_amount" check ("amountMicroUsd" >= 0);`);
    this.addSql(`alter table "billing_line_item" add constraint "CHK_billing_line_window" check ("periodEnd" >= "periodStart");`);
    this.addSql(`alter table "billing_line_item" add constraint "CHK_billing_line_source" check ("quantities" is not null and num_nonnulls("workloadId", "placementId", "assignmentGeneration", "placementPriceId") = case "sourceType" when 'volume_usage_period' then 0 else 4 end);`);

    this.addSql(`alter table "billing_line_quarantine" add constraint "FK_billing_line_quarantine_line" foreign key ("lineItemId") references "billing_line_item" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "billing_line_quarantine" add constraint "CHK_billing_line_quarantine_fault_domain" check ("faultDomain" in ('machine', 'platform'));`);
    this.addSql(`alter table "billing_line_quarantine" add constraint "CHK_billing_line_quarantine_failure" check ("failureCode" in ('evidence_missing', 'evidence_schema_unsupported', 'evidence_reference_mismatch', 'line_content_mismatch', 'price_mismatch', 'machine_evidence_invalid', 'edge_evidence_invalid', 'attestation_mismatch', 'charge_exceeds_attestation', 'machine_verification_failed', 'audit_exception'));`);

    this.addSql(`alter table "billing_line_adjustment" add constraint "billing_line_adjustment_lineItemId_fkey" foreign key ("lineItemId") references "billing_line_item" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "billing_line_adjustment" add constraint "CHK_billing_line_adjustment_kind" check (kind in ('credit', 'debit'));`);
    this.addSql(`alter table "billing_line_adjustment" add constraint "CHK_billing_line_adjustment_supply" check ("supplyCostMicroUsd" >= 0 and "supplyCostMicroUsd" <= "amountMicroUsd");`);
    this.addSql(`alter table "billing_line_adjustment" add constraint "CHK_billing_line_adjustment_amount" check ("amountMicroUsd" > 0);`);

    this.addSql(`alter table "billing_evidence_bundle" add constraint "FK_billing_evidence_bundle_line" foreign key ("lineItemId") references "billing_line_item" ("id") on update no action on delete restrict;`);

    this.addSql(`alter table "machine_usage_receipt" add constraint "FK_machine_usage_receipt_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "FK_machine_usage_receipt_session" foreign key ("sessionId") references "machine_session" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "FK_machine_usage_receipt_placement" foreign key ("placementId") references "workload_placement" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "FK_machine_usage_receipt_predecessor" foreign key ("predecessorId") references "machine_usage_receipt" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "CHK_machine_usage_receipt_state" check ("state" in ('creating', 'restoring', 'destroyed', 'destroying', 'started', 'paused', 'stopped', 'starting', 'stopping', 'resizing', 'error', 'unknown', 'pulling_image'));`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "CHK_machine_usage_receipt_interval_start_state" check ("intervalStartState" in ('creating', 'restoring', 'destroyed', 'destroying', 'started', 'paused', 'stopped', 'starting', 'stopping', 'resizing', 'error', 'unknown', 'pulling_image'));`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "CHK_machine_usage_receipt_interval" check ("sampledAt" >= "intervalStartAt");`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "CHK_machine_usage_receipt_network" check ("internetEgressBytes" >= 0 and "internetIngressBytes" >= 0 and "hostEgressBytes" >= 0 and "hostIngressBytes" >= 0 and "tapEgressBytes" >= 0 and "tapIngressBytes" >= 0 and "acceptedInternetEgressDeltaBytes" >= 0 and "acceptedInternetIngressDeltaBytes" >= 0 and "clampedInternetEgressBytes" >= 0 and "clampedInternetIngressBytes" >= 0 and "hostEgressDeltaBytes" >= 0 and "hostIngressDeltaBytes" >= 0);`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "CHK_machine_usage_receipt_counters" check ("sequence" > 0 and "runningMillis" >= 0 and "acceptedComputeDeltaMillis" >= 0 and "acceptedStorageDeltaMillis" >= 0);`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "CHK_machine_usage_receipt_resources" check (cpu >= 0 and "memoryGiB" >= 0 and "diskGiB" >= 0 and gpu >= 0);`);
    this.addSql(`alter table "machine_usage_receipt" add constraint "CHK_machine_usage_receipt_generation" check ("assignmentGeneration" > 0);`);

    this.addSql(`alter table "machine_reliability_event" add constraint "FK_machine_reliability_event_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "machine_reliability_event" add constraint "FK_machine_reliability_event_placement" foreign key ("placementId") references "workload_placement" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "machine_reliability_event" add constraint "FK_machine_reliability_event_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "machine_reliability_event" add constraint "FK_machine_reliability_event_job" foreign key ("jobId") references "job" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_reliability_event" add constraint "FK_machine_reliability_event_session" foreign key ("machineSessionId") references "machine_session" ("id") on update no action on delete set null;`);
    this.addSql(`alter table "machine_reliability_event" add constraint "FK_machine_reliability_event_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "machine_reliability_event" add constraint "CHK_machine_reliability_event_source" check ("source" in ('machine', 'platform'));`);
    this.addSql(`alter table "machine_reliability_event" add constraint "CHK_machine_reliability_event_fault_domain" check ("faultDomain" in ('machine', 'workload', 'customer_configuration', 'control_plane', 'external', 'unknown'));`);
    this.addSql(`alter table "machine_reliability_event" add constraint "CHK_machine_reliability_event_severity" check ("severity" in ('info', 'warning', 'error'));`);
    this.addSql(`alter table "machine_reliability_event" add constraint "CHK_machine_reliability_event_outcome" check ("outcome" in ('success', 'failure', 'unattributed', 'neutral'));`);
    this.addSql(`alter table "machine_reliability_event" add constraint "CHK_machine_reliability_event_subject" check (("jobId" is not null and "jobAttempt" > 0 and "specGeneration" is null) or ("jobId" is null and "jobAttempt" is null and "specGeneration" >= 0));`);

    this.addSql(`alter table "exposure_backend" add constraint "FK_exposure_backend_exposure" foreign key ("exposureId") references "exposure" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "exposure_backend" add constraint "FK_exposure_backend_placement_fence" foreign key ("placementId", "workloadId", "machineId", "assignmentGeneration") references "workload_placement" ("id", "workloadId", "machineId", "assignmentGeneration") on update no action on delete restrict;`);
    this.addSql(`alter table "exposure_backend" add constraint "FK_exposure_backend_edge" foreign key ("edgeId") references "network_edge" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "exposure_backend" add constraint "FK_exposure_backend_binding" foreign key ("bindingId") references "machine_edge_binding" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_public_port" check ("publicPort" is null or ("publicPort" >= 1 and "publicPort" <= 65535));`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_target_port" check ("targetPort" >= 1 and "targetPort" <= 65535);`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_cutover" check ("cutoverVerifiedAt" IS NULL OR ("cutoverStartedAt" IS NOT NULL AND "cutoverVerifiedAt" >= "cutoverStartedAt"));`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_state" check ("state" IN ('pending', 'active', 'draining', 'failed', 'released'));`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_protocol" check ("protocol" IN ('http', 'tcp', 'udp'));`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_target_revision" check ("targetRevision" > 0);`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_binding_revision" check ("bindingRevision" > 0);`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_machine_session_generation" check ("machineSessionGeneration" > 0);`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_assignment_generation" check ("assignmentGeneration" > 0);`);
    this.addSql(`alter table "exposure_backend" add constraint "CHK_exposure_backend_exposure_generation" check ("exposureGeneration" > 0);`);

    this.addSql(`alter table "early_session_failure" add constraint "FK_early_session_failure_placement" foreign key ("placementId") references "workload_placement" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "early_session_failure" add constraint "FK_early_session_failure_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "early_session_failure" add constraint "FK_early_session_failure_customer" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete cascade;`);

    this.addSql(`alter table "workload_secret_binding" add constraint "FK_workload_secret_binding_workload" foreign key ("workloadId", "organizationId") references "workload" ("id", "organizationId") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_secret_binding" add constraint "FK_workload_secret_binding_secret" foreign key ("secretId", "organizationId") references "secret" ("id", "organizationId") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_secret_binding" add constraint "FK_workload_secret_binding_version" foreign key ("secretVersionId", "organizationId", "secretId") references "secret_version" ("id", "organizationId", "secretId") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_secret_binding" add constraint "CHK_workload_secret_binding_principal_type" check ("createdByPrincipalType" in ('human'));`);
    this.addSql(`alter table "workload_secret_binding" add constraint "CHK_workload_secret_binding_version" check ("secretVersion" > 0);`);

    this.addSql(`alter table "workload_secret_binding_set" add constraint "FK_workload_secret_binding_set_workload" foreign key ("workloadId") references "workload" ("id") on update no action on delete cascade;`);
    this.addSql(`alter table "workload_secret_binding_set" add constraint "FK_workload_secret_binding_set_organization" foreign key ("organizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_secret_binding_set" add constraint "CHK_workload_secret_binding_set_version" check ("resourceVersion" > 0);`);

    this.addSql(`alter table "workload_usage_periods" add constraint "FK_workload_usage_periods_customer_organization" foreign key ("customerOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_usage_periods" add constraint "FK_workload_usage_periods_host_organization" foreign key ("hostOrganizationId") references "organization" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_usage_periods" add constraint "FK_workload_usage_periods_placement" foreign key ("placementId") references "workload_placement" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_usage_periods" add constraint "FK_workload_usage_periods_machine" foreign key ("machineId") references "machine" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_usage_periods" add constraint "FK_workload_usage_periods_price" foreign key ("placementPriceId") references "placement_price" ("id") on update no action on delete restrict;`);
    this.addSql(`alter table "workload_usage_periods" add constraint "CHK_workload_usage_periods_compute_session" check (("runningSince" is not null) = ("mode" = 'full'));`);
    this.addSql(`alter table "workload_usage_periods" add constraint "CHK_workload_usage_periods_mode" check ("mode" in ('full', 'disk'));`);
    this.addSql(`alter table "workload_usage_periods" add constraint "CHK_workload_usage_periods_assignment_generation" check ("assignmentGeneration" > 0);`);
  }

  override down(): void | Promise<void> {
    this.addSql(`alter table "billing_ledger_entry" drop constraint "FK_billing_ledger_entry_account";`);
    this.addSql(`alter table "billing_ledger_entry" drop constraint "FK_billing_ledger_entry_transaction";`);
    this.addSql(`alter table "snapshot" drop constraint "snapshot_buildInfoSnapshotRef_fk";`);
    this.addSql(`alter table "workload" drop constraint "FK_workload_build_info";`);
    this.addSql(`alter table "earnings_posting" drop constraint "FK_earnings_posting_collection_run";`);
    this.addSql(`alter table "network_edge_session" drop constraint "FK_network_edge_session_edge";`);
    this.addSql(`alter table "edge_usage_checkpoint" drop constraint "FK_edge_usage_checkpoint_edge";`);
    this.addSql(`alter table "machine_edge_binding" drop constraint "FK_machine_edge_binding_edge";`);
    this.addSql(`alter table "exposure_backend" drop constraint "FK_exposure_backend_edge";`);
    this.addSql(`alter table "sanctioned_address" drop constraint "FK_sanctioned_address_party";`);
    this.addSql(`alter table "twoFactor" drop constraint "two_factor_user_id_fk";`);
    this.addSql(`alter table "template_bookmark" drop constraint "FK_template_bookmark_user";`);
    this.addSql(`alter table "settlement_alert" drop constraint "FK_settlement_alert_acknowledged_by";`);
    this.addSql(`alter table "session" drop constraint "session_user_id_fk";`);
    this.addSql(`alter table "passkey" drop constraint "passkey_user_id_fk";`);
    this.addSql(`alter table "organization" drop constraint "organization_createdBy_fk";`);
    this.addSql(`alter table "organization" drop constraint "organization_egressTierOverrideSetBy_fk";`);
    this.addSql(`alter table "team_wallet" drop constraint "FK_team_wallet_created_by_user";`);
    this.addSql(`alter table "team_wallet_owner" drop constraint "FK_team_wallet_owner_user";`);
    this.addSql(`alter table "team_wallet_owner" drop constraint "FK_team_wallet_owner_requested_by_user";`);
    this.addSql(`alter table "support_access_grant" drop constraint "FK_support_access_grant_grantedBy";`);
    this.addSql(`alter table "support_access_grant" drop constraint "FK_support_access_grant_requestedBy";`);
    this.addSql(`alter table "support_access_grant" drop constraint "FK_support_access_grant_approvedBy";`);
    this.addSql(`alter table "support_access_grant" drop constraint "FK_support_access_grant_revokedBy";`);
    this.addSql(`alter table "sanctions_case" drop constraint "FK_sanctions_case_decided_by";`);
    this.addSql(`alter table "sanctions_appeal" drop constraint "FK_sanctions_appeal_submitted_by";`);
    this.addSql(`alter table "sanctions_appeal" drop constraint "FK_sanctions_appeal_decided_by";`);
    this.addSql(`alter table "project" drop constraint "FK_project_created_by";`);
    this.addSql(`alter table "payment_wallet" drop constraint "FK_payment_wallet_linked_by_user";`);
    this.addSql(`alter table "organization_quota_increase_request" drop constraint "FK_quota_increase_request_requested_by";`);
    this.addSql(`alter table "organization_quota_increase_request" drop constraint "FK_quota_increase_request_reviewed_by";`);
    this.addSql(`alter table "ofac_report" drop constraint "FK_ofac_report_filed_by";`);
    this.addSql(`alter table "ofac_report" drop constraint "FK_ofac_report_closed_by";`);
    this.addSql(`alter table "member" drop constraint "member_userId_fk";`);
    this.addSql(`alter table "machine_price_card" drop constraint "FK_machine_price_card_created_by";`);
    this.addSql(`alter table "invitation" drop constraint "invitation_inviterId_fk";`);
    this.addSql(`alter table "git_provider" drop constraint "FK_git_provider_created_by";`);
    this.addSql(`alter table "environment" drop constraint "FK_environment_created_by";`);
    this.addSql(`alter table "customer_refund" drop constraint "FK_customer_refund_requested_by";`);
    this.addSql(`alter table "consumption_tax_remittance" drop constraint "FK_consumption_tax_remittance_recorded_by";`);
    this.addSql(`alter table "consumption_tax_filing" drop constraint "FK_consumption_tax_filing_filed_by";`);
    this.addSql(`alter table "blocked_property_batch" drop constraint "FK_blocked_property_batch_built_by";`);
    this.addSql(`alter table "auto_top_up" drop constraint "FK_auto_top_up_enabled_by_user";`);
    this.addSql(`alter table "account" drop constraint "account_user_id_fk";`);
    this.addSql(`alter table "abuse_case" drop constraint "FK_abuse_case_resolved_by";`);
    this.addSql(`alter table "abuse_case" drop constraint "FK_abuse_case_reviewed_by";`);
    this.addSql(`alter table "abuse_report" drop constraint "FK_abuse_report_reporter_user";`);
    this.addSql(`alter table "abuse_report" drop constraint "FK_abuse_report_decided_by";`);
    this.addSql(`alter table "abuse_case_action" drop constraint "FK_abuse_case_action_actor";`);
    this.addSql(`alter table "abuse_appeal" drop constraint "FK_abuse_appeal_submitted_by";`);
    this.addSql(`alter table "abuse_appeal" drop constraint "FK_abuse_appeal_decided_by";`);
    this.addSql(`alter table "service" drop constraint "FK_service_created_by";`);
    this.addSql(`alter table "wallet_transaction" drop constraint "FK_wallet_transaction_submitted_by_user";`);
    this.addSql(`alter table "earnings_reduction" drop constraint "FK_earnings_reduction_created_by";`);
    this.addSql(`alter table "host_offset" drop constraint "FK_host_offset_created_by";`);
    this.addSql(`alter table "delivery" drop constraint "FK_delivery_user";`);
    this.addSql(`alter table "ssh_access" drop constraint "FK_ssh_access_user";`);
    this.addSql(`alter table "team_wallet_owner" drop constraint "FK_team_wallet_owner_passkey";`);
    this.addSql(`alter table "team_wallet" drop constraint "FK_team_wallet_organization";`);
    this.addSql(`alter table "tag" drop constraint "FK_tag_organization";`);
    this.addSql(`alter table "support_access_grant" drop constraint "FK_support_access_grant_organization";`);
    this.addSql(`alter table "storage_charge" drop constraint "FK_storage_charge_organization";`);
    this.addSql(`alter table "ssh_known_host" drop constraint "FK_ssh_known_host_organization";`);
    this.addSql(`alter table "ssh_key" drop constraint "FK_ssh_key_organization";`);
    this.addSql(`alter table "snapshot" drop constraint "FK_snapshot_organization";`);
    this.addSql(`alter table "settlement_event" drop constraint "FK_settlement_event_customer_organization";`);
    this.addSql(`alter table "settlement_event" drop constraint "FK_settlement_event_host_organization";`);
    this.addSql(`alter table "secret" drop constraint "FK_secret_organization";`);
    this.addSql(`alter table "sanctions_subject" drop constraint "FK_sanctions_subject_organization";`);
    this.addSql(`alter table "sanctions_case" drop constraint "FK_sanctions_case_organization";`);
    this.addSql(`alter table "registry" drop constraint "FK_registry_organization";`);
    this.addSql(`alter table "project" drop constraint "FK_project_organization";`);
    this.addSql(`alter table "payment_wallet" drop constraint "FK_payment_wallet_organization";`);
    this.addSql(`alter table "payment_channel" drop constraint "FK_payment_channel_customer_organization";`);
    this.addSql(`alter table "organization_suspension" drop constraint "FK_organization_suspension_organization";`);
    this.addSql(`alter table "organizationRole" drop constraint "organizationRole_organizationId_fk";`);
    this.addSql(`alter table "organization_quota_increase_request" drop constraint "FK_quota_increase_request_organization";`);
    this.addSql(`alter table "organization_quota" drop constraint "organization_quota_organizationId_fk";`);
    this.addSql(`alter table "organization_limits" drop constraint "organization_limits_organizationId_fk";`);
    this.addSql(`alter table "organization_funding" drop constraint "FK_organization_funding_organization";`);
    this.addSql(`alter table "organization_egress_month" drop constraint "FK_organization_egress_month_organization";`);
    this.addSql(`alter table "notification_channel" drop constraint "FK_notification_channel_organization";`);
    this.addSql(`alter table "machine" drop constraint "FK_machine_organization";`);
    this.addSql(`alter table "supplier_account" drop constraint "FK_supplier_account_host_organization";`);
    this.addSql(`alter table "log_volume" drop constraint "FK_log_volume_organization";`);
    this.addSql(`alter table "host_tax_profile" drop constraint "FK_host_tax_profile_organization";`);
    this.addSql(`alter table "host_tax_form" drop constraint "FK_host_tax_form_organization";`);
    this.addSql(`alter table "host_tax_year" drop constraint "FK_host_tax_year_organization";`);
    this.addSql(`alter table "host_tax_filing" drop constraint "FK_host_tax_filing_organization";`);
    this.addSql(`alter table "host_profile" drop constraint "FK_host_profile_organization";`);
    this.addSql(`alter table "destination" drop constraint "FK_destination_organization";`);
    this.addSql(`alter table "delivery_message" drop constraint "FK_delivery_message_organization";`);
    this.addSql(`alter table "delegated_signer" drop constraint "FK_delegated_signer_organization";`);
    this.addSql(`alter table "database_certificate_authority" drop constraint "FK_database_certificate_authority_organization";`);
    this.addSql(`alter table "billing_tax_evidence" drop constraint "FK_billing_tax_evidence_organization";`);
    this.addSql(`alter table "billing_receipt" drop constraint "FK_billing_receipt_organization";`);
    this.addSql(`alter table "billing_profile" drop constraint "FK_billing_profile_organization";`);
    this.addSql(`alter table "billing_budget_version" drop constraint "FK_billing_budget_version_organization";`);
    this.addSql(`alter table "billing_budget" drop constraint "billing_budget_organizationId_fkey";`);
    this.addSql(`alter table "auto_sweep" drop constraint "FK_auto_sweep_organization";`);
    this.addSql(`alter table "apikey" drop constraint "apikey_reference_id_fk";`);
    this.addSql(`alter table "api_key_budget" drop constraint "FK_api_key_budget_organization";`);
    this.addSql(`alter table "member" drop constraint "member_organizationId_fk";`);
    this.addSql(`alter table "machine_price_card" drop constraint "FK_machine_price_card_organization";`);
    this.addSql(`alter table "invitation" drop constraint "invitation_organizationId_fk";`);
    this.addSql(`alter table "git_provider" drop constraint "FK_git_provider_organization";`);
    this.addSql(`alter table "environment" drop constraint "FK_environment_organization";`);
    this.addSql(`alter table "customer_refund" drop constraint "FK_customer_refund_customer_organization";`);
    this.addSql(`alter table "auto_top_up" drop constraint "FK_auto_top_up_organization";`);
    this.addSql(`alter table "volume" drop constraint "FK_volume_organization";`);
    this.addSql(`alter table "service" drop constraint "FK_service_organization";`);
    this.addSql(`alter table "suspension_stopped_service" drop constraint "FK_suspension_stopped_service_organization";`);
    this.addSql(`alter table "service_redirect" drop constraint "FK_service_redirect_organization";`);
    this.addSql(`alter table "service_patch" drop constraint "FK_service_patch_organization";`);
    this.addSql(`alter table "service_mount" drop constraint "FK_service_mount_organization";`);
    this.addSql(`alter table "service_maintenance" drop constraint "FK_service_maintenance_organization";`);
    this.addSql(`alter table "service_basic_auth" drop constraint "FK_service_basic_auth_organization";`);
    this.addSql(`alter table "service_backup" drop constraint "FK_service_backup_organization";`);
    this.addSql(`alter table "schedule" drop constraint "FK_schedule_organization";`);
    this.addSql(`alter table "preview_deployment" drop constraint "FK_preview_deployment_organization";`);
    this.addSql(`alter table "volume_archive" drop constraint "FK_volume_archive_organization";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_organization";`);
    this.addSql(`alter table "rollback" drop constraint "FK_rollback_organization";`);
    this.addSql(`alter table "build" drop constraint "FK_build_organization";`);
    this.addSql(`alter table "volume_backup" drop constraint "FK_volume_backup_organization";`);
    this.addSql(`alter table "host_withdrawal" drop constraint "FK_host_withdrawal_host_organization";`);
    this.addSql(`alter table "earnings_reduction" drop constraint "FK_earnings_reduction_host_organization";`);
    this.addSql(`alter table "host_offset" drop constraint "FK_host_offset_host_organization";`);
    this.addSql(`alter table "earnings_posting_item" drop constraint "FK_earnings_posting_item_host_organization";`);
    this.addSql(`alter table "webhook_endpoint" drop constraint "FK_webhook_endpoint_organization";`);
    this.addSql(`alter table "workload" drop constraint "FK_workload_organization";`);
    this.addSql(`alter table "sandbox" drop constraint "FK_sandbox_organization";`);
    this.addSql(`alter table "domain" drop constraint "FK_domain_organization";`);
    this.addSql(`alter table "exposure" drop constraint "FK_exposure_organization";`);
    this.addSql(`alter table "public_port_reservation" drop constraint "FK_public_port_reservation_organization";`);
    this.addSql(`alter table "service_port" drop constraint "FK_service_port_organization";`);
    this.addSql(`alter table "placement_price" drop constraint "FK_placement_price_customer_organization";`);
    this.addSql(`alter table "placement_price" drop constraint "FK_placement_price_host_organization";`);
    this.addSql(`alter table "workload_billable_usage" drop constraint "FK_workload_billable_usage_customer_organization";`);
    this.addSql(`alter table "workload_billable_usage" drop constraint "FK_workload_billable_usage_host_organization";`);
    this.addSql(`alter table "placement_billing_authorization" drop constraint "FK_placement_billing_authorization_customer_organization";`);
    this.addSql(`alter table "placement_billing_authorization" drop constraint "FK_placement_billing_authorization_host_organization";`);
    this.addSql(`alter table "payment_channel_charge" drop constraint "FK_payment_channel_charge_host_organization";`);
    this.addSql(`alter table "volume_usage_period" drop constraint "FK_volume_usage_period_customer_organization";`);
    this.addSql(`alter table "volume_usage_period" drop constraint "FK_volume_usage_period_host_organization";`);
    this.addSql(`alter table "customer_refund_line" drop constraint "FK_customer_refund_line_host_organization";`);
    this.addSql(`alter table "billing_line_item" drop constraint "FK_billing_line_item_customer_organization";`);
    this.addSql(`alter table "billing_line_item" drop constraint "FK_billing_line_item_host_organization";`);
    this.addSql(`alter table "machine_reliability_event" drop constraint "FK_machine_reliability_event_customer_organization";`);
    this.addSql(`alter table "early_session_failure" drop constraint "FK_early_session_failure_customer";`);
    this.addSql(`alter table "workload_secret_binding_set" drop constraint "FK_workload_secret_binding_set_organization";`);
    this.addSql(`alter table "workload_usage_periods" drop constraint "FK_workload_usage_periods_customer_organization";`);
    this.addSql(`alter table "workload_usage_periods" drop constraint "FK_workload_usage_periods_host_organization";`);
    this.addSql(`alter table "team_wallet_owner" drop constraint "FK_team_wallet_owner_team_wallet";`);
    this.addSql(`alter table "wallet_transaction" drop constraint "FK_wallet_transaction_team_wallet";`);
    this.addSql(`alter table "project_tag" drop constraint "FK_project_tag_tag";`);
    this.addSql(`alter table "service_tag" drop constraint "FK_service_tag_tag";`);
    this.addSql(`alter table "compose" drop constraint "FK_git_source_ssh_key";`);
    this.addSql(`alter table "application" drop constraint "FK_git_source_ssh_key";`);
    this.addSql(`alter table "secret_version" drop constraint "FK_secret_version_secret";`);
    this.addSql(`alter table "workload_secret_binding" drop constraint "FK_workload_secret_binding_secret";`);
    this.addSql(`alter table "workload_secret_binding" drop constraint "FK_workload_secret_binding_version";`);
    this.addSql(`alter table "sanctions_appeal" drop constraint "FK_sanctions_appeal_case";`);
    this.addSql(`alter table "ofac_report" drop constraint "FK_ofac_report_case";`);
    this.addSql(`alter table "sanctions_rejection" drop constraint "FK_sanctions_rejection_case";`);
    this.addSql(`alter table "blocked_property_batch" drop constraint "FK_blocked_property_batch_case";`);
    this.addSql(`alter table "earnings_reduction" drop constraint "FK_earnings_reduction_sanctions_case";`);
    this.addSql(`alter table "host_offset" drop constraint "FK_host_offset_sanctions_case";`);
    this.addSql(`alter table "project_tag" drop constraint "FK_project_tag_project";`);
    this.addSql(`alter table "member_access" drop constraint "FK_member_access_project";`);
    this.addSql(`alter table "environment" drop constraint "FK_environment_project";`);
    this.addSql(`alter table "payment_voucher" drop constraint "FK_payment_voucher_channel";`);
    this.addSql(`alter table "payment_channel_charge" drop constraint "FK_payment_channel_charge_channel";`);
    this.addSql(`alter table "payment_channel" drop constraint "FK_payment_channel_latest_voucher";`);
    this.addSql(`alter table "signature_audit" drop constraint "FK_signature_audit_voucher";`);
    this.addSql(`alter table "delivery" drop constraint "FK_delivery_channel";`);
    this.addSql(`alter table "supplier_account" drop constraint "FK_supplier_account_machine";`);
    this.addSql(`alter table "snapshot_machine" drop constraint "FK_snapshot_machine_machine";`);
    this.addSql(`alter table "machine_threshold" drop constraint "FK_machine_threshold_machine";`);
    this.addSql(`alter table "machine_snapshot_target" drop constraint "FK_machine_snapshot_target_machine";`);
    this.addSql(`alter table "machine_session" drop constraint "FK_machine_session_machine";`);
    this.addSql(`alter table "machine_revocation" drop constraint "FK_machine_revocation_machine";`);
    this.addSql(`alter table "machine_public_address" drop constraint "FK_machine_public_address_machine";`);
    this.addSql(`alter table "machine_observation" drop constraint "FK_machine_observation_machine";`);
    this.addSql(`alter table "machine_host_key" drop constraint "FK_machine_host_key_machine";`);
    this.addSql(`alter table "machine_health_gap" drop constraint "FK_machine_health_gap_machine";`);
    this.addSql(`alter table "machine_fingerprint_component" drop constraint "FK_machine_fingerprint_component_machine";`);
    this.addSql(`alter table "machine_edge_binding" drop constraint "FK_machine_edge_binding_machine";`);
    this.addSql(`alter table "machine_connection_coverage" drop constraint "FK_machine_connection_coverage_machine";`);
    this.addSql(`alter table "machine_benchmark" drop constraint "FK_machine_benchmark_machine";`);
    this.addSql(`alter table "machine_assessment" drop constraint "FK_machine_assessment_machine";`);
    this.addSql(`alter table "job" drop constraint "FK_job_machine";`);
    this.addSql(`alter table "machine_qualification_challenge" drop constraint "FK_machine_qualification_challenge_machine";`);
    this.addSql(`alter table "log_volume" drop constraint "FK_log_volume_machine";`);
    this.addSql(`alter table "machine_price_card" drop constraint "FK_machine_price_card_machine";`);
    this.addSql(`alter table "machine_listing" drop constraint "FK_machine_listing_machine";`);
    this.addSql(`alter table "environment" drop constraint "FK_environment_machine";`);
    this.addSql(`alter table "abuse_case" drop constraint "FK_abuse_case_machine";`);
    this.addSql(`alter table "verification_review" drop constraint "FK_verification_review_machine";`);
    this.addSql(`alter table "banned_hardware" drop constraint "FK_banned_hardware_machine";`);
    this.addSql(`alter table "volume" drop constraint "FK_volume_active_machine";`);
    this.addSql(`alter table "volume" drop constraint "FK_volume_home_machine";`);
    this.addSql(`alter table "stale_volume_copy" drop constraint "FK_stale_volume_copy_machine";`);
    this.addSql(`alter table "service" drop constraint "FK_service_machine";`);
    this.addSql(`alter table "machine_volume_reading" drop constraint "FK_machine_volume_reading_machine";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_machine";`);
    this.addSql(`alter table "host_payout_registration" drop constraint "FK_host_payout_registration_machine";`);
    this.addSql(`alter table "earnings_posting_item" drop constraint "FK_earnings_posting_item_machine";`);
    this.addSql(`alter table "workload" drop constraint "FK_workload_machine";`);
    this.addSql(`alter table "workload" drop constraint "FK_workload_prev_machine";`);
    this.addSql(`alter table "workload" drop constraint "FK_workload_pinned_machine";`);
    this.addSql(`alter table "machine_spot_check" drop constraint "FK_machine_spot_check_machine";`);
    this.addSql(`alter table "workload_observed_status" drop constraint "FK_workload_observed_status_machine";`);
    this.addSql(`alter table "workload_placement" drop constraint "FK_workload_placement_machine";`);
    this.addSql(`alter table "secret_delivery_event" drop constraint "FK_secret_delivery_event_machine";`);
    this.addSql(`alter table "placement_price" drop constraint "FK_placement_price_machine";`);
    this.addSql(`alter table "workload_billable_usage" drop constraint "FK_workload_billable_usage_machine";`);
    this.addSql(`alter table "payment_channel_charge" drop constraint "FK_payment_channel_charge_machine";`);
    this.addSql(`alter table "volume_usage_period" drop constraint "FK_volume_usage_period_machine";`);
    this.addSql(`alter table "machine_usage_receipt" drop constraint "FK_machine_usage_receipt_machine";`);
    this.addSql(`alter table "machine_reliability_event" drop constraint "FK_machine_reliability_event_machine";`);
    this.addSql(`alter table "early_session_failure" drop constraint "FK_early_session_failure_machine";`);
    this.addSql(`alter table "workload_usage_periods" drop constraint "FK_workload_usage_periods_machine";`);
    this.addSql(`alter table "machine_observation" drop constraint "FK_machine_observation_session";`);
    this.addSql(`alter table "machine_qualification_challenge" drop constraint "FK_machine_qualification_challenge_session";`);
    this.addSql(`alter table "secret_delivery_event" drop constraint "FK_secret_delivery_event_session";`);
    this.addSql(`alter table "machine_usage_receipt" drop constraint "FK_machine_usage_receipt_session";`);
    this.addSql(`alter table "machine_reliability_event" drop constraint "FK_machine_reliability_event_session";`);
    this.addSql(`alter table "exposure_backend" drop constraint "FK_exposure_backend_binding";`);
    this.addSql(`alter table "machine" drop constraint "FK_machine_latest_benchmark";`);
    this.addSql(`alter table "machine_qualification_challenge" drop constraint "FK_machine_qualification_challenge_job";`);
    this.addSql(`alter table "machine_reliability_event" drop constraint "FK_machine_reliability_event_job";`);
    this.addSql(`alter table "machine_qualification_evidence" drop constraint "FK_machine_qualification_evidence_challenge";`);
    this.addSql(`alter table "host_tax_year" drop constraint "FK_host_tax_year_recipient_form";`);
    this.addSql(`alter table "host_tax_filing" drop constraint "FK_host_tax_filing_corrects";`);
    this.addSql(`alter table "backup_purge" drop constraint "FK_backup_purge_destination";`);
    this.addSql(`alter table "service_backup" drop constraint "FK_service_backup_destination";`);
    this.addSql(`alter table "volume_archive" drop constraint "FK_volume_archive_destination";`);
    this.addSql(`alter table "delivery" drop constraint "FK_delivery_message";`);
    this.addSql(`alter table "signature_audit" drop constraint "FK_signature_audit_delegated_signer";`);
    this.addSql(`alter table "api_key_budget" drop constraint "FK_api_key_budget_api_key";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_api_key";`);
    this.addSql(`alter table "workload" drop constraint "FK_workload_api_key";`);
    this.addSql(`alter table "sanctions_rejection" drop constraint "FK_sanctions_rejection_report";`);
    this.addSql(`alter table "member_access" drop constraint "FK_member_access_member";`);
    this.addSql(`alter table "machine_listing" drop constraint "FK_machine_listing_current_price_card";`);
    this.addSql(`alter table "placement_price" drop constraint "FK_placement_price_price_card";`);
    this.addSql(`alter table "placement_price" drop constraint "FK_placement_price_price_increase_card";`);
    this.addSql(`alter table "volume_usage_period" drop constraint "FK_volume_usage_period_price_card";`);
    this.addSql(`alter table "preview_deployment" drop constraint "FK_preview_deployment_git_provider";`);
    this.addSql(`alter table "compose" drop constraint "FK_git_source_github_provider";`);
    this.addSql(`alter table "compose" drop constraint "FK_git_source_gitlab_provider";`);
    this.addSql(`alter table "compose" drop constraint "FK_git_source_bitbucket_provider";`);
    this.addSql(`alter table "compose" drop constraint "FK_git_source_gitea_provider";`);
    this.addSql(`alter table "application" drop constraint "FK_git_source_github_provider";`);
    this.addSql(`alter table "application" drop constraint "FK_git_source_gitlab_provider";`);
    this.addSql(`alter table "application" drop constraint "FK_git_source_bitbucket_provider";`);
    this.addSql(`alter table "application" drop constraint "FK_git_source_gitea_provider";`);
    this.addSql(`alter table "service" drop constraint "FK_service_environment";`);
    this.addSql(`alter table "sandbox" drop constraint "FK_sandbox_environment";`);
    this.addSql(`alter table "earnings_reduction" drop constraint "FK_earnings_reduction_customer_refund";`);
    this.addSql(`alter table "host_offset" drop constraint "FK_host_offset_customer_refund";`);
    this.addSql(`alter table "customer_refund_line" drop constraint "FK_customer_refund_line_refund";`);
    this.addSql(`alter table "consumption_tax_remittance" drop constraint "FK_consumption_tax_remittance_reverses";`);
    this.addSql(`alter table "abuse_report" drop constraint "FK_abuse_report_case";`);
    this.addSql(`alter table "abuse_evidence" drop constraint "FK_abuse_evidence_case";`);
    this.addSql(`alter table "abuse_case_action" drop constraint "FK_abuse_case_action_case";`);
    this.addSql(`alter table "abuse_appeal" drop constraint "FK_abuse_appeal_case";`);
    this.addSql(`alter table "banned_hardware" drop constraint "FK_banned_hardware_abuse_case";`);
    this.addSql(`alter table "banned_hardware" drop constraint "FK_banned_hardware_verification_review";`);
    this.addSql(`alter table "stale_volume_copy" drop constraint "FK_stale_volume_copy_volume";`);
    this.addSql(`alter table "service" drop constraint "FK_service_data_volume";`);
    this.addSql(`alter table "machine_volume_reading" drop constraint "FK_machine_volume_reading_volume";`);
    this.addSql(`alter table "volume_backup" drop constraint "FK_volume_backup_volume";`);
    this.addSql(`alter table "payment_channel_charge" drop constraint "FK_payment_channel_charge_volume";`);
    this.addSql(`alter table "volume_usage_period" drop constraint "FK_volume_usage_period_volume";`);
    this.addSql(`alter table "suspension_stopped_service" drop constraint "FK_suspension_stopped_service_service";`);
    this.addSql(`alter table "service_tag" drop constraint "FK_service_tag_service";`);
    this.addSql(`alter table "service_rollout" drop constraint "FK_service_rollout_service";`);
    this.addSql(`alter table "service_request_metric" drop constraint "FK_service_request_metric_service";`);
    this.addSql(`alter table "service_redirect" drop constraint "FK_service_redirect_service";`);
    this.addSql(`alter table "service_reachability" drop constraint "FK_service_reachability_service";`);
    this.addSql(`alter table "service_patch" drop constraint "FK_service_patch_service";`);
    this.addSql(`alter table "service_mount" drop constraint "FK_service_mount_service";`);
    this.addSql(`alter table "service_maintenance" drop constraint "FK_service_maintenance_service";`);
    this.addSql(`alter table "service_basic_auth" drop constraint "FK_service_basic_auth_service";`);
    this.addSql(`alter table "service_backup" drop constraint "FK_service_backup_service";`);
    this.addSql(`alter table "schedule" drop constraint "FK_schedule_service";`);
    this.addSql(`alter table "preview_deployment" drop constraint "FK_preview_deployment_service";`);
    this.addSql(`alter table "database" drop constraint "FK_database_service";`);
    this.addSql(`alter table "compose" drop constraint "FK_compose_service";`);
    this.addSql(`alter table "application" drop constraint "FK_application_service";`);
    this.addSql(`alter table "volume_archive" drop constraint "FK_volume_archive_service";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_service";`);
    this.addSql(`alter table "rollback" drop constraint "FK_rollback_service";`);
    this.addSql(`alter table "build" drop constraint "FK_build_service";`);
    this.addSql(`alter table "domain" drop constraint "FK_domain_service";`);
    this.addSql(`alter table "service_port" drop constraint "FK_service_port_service";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_service_backup";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_schedule";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_preview_deployment";`);
    this.addSql(`alter table "domain" drop constraint "FK_domain_preview_deployment";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_volume_archive";`);
    this.addSql(`alter table "rollback" drop constraint "FK_rollback_deployment";`);
    this.addSql(`alter table "deployment_command" drop constraint "FK_deployment_command_deployment";`);
    this.addSql(`alter table "build" drop constraint "FK_build_deployment";`);
    this.addSql(`alter table "deployment" drop constraint "FK_deployment_rollback";`);
    this.addSql(`alter table "settlement_transaction" drop constraint "FK_settlement_transaction_wallet_transaction";`);
    this.addSql(`alter table "host_withdrawal" drop constraint "FK_host_withdrawal_transaction";`);
    this.addSql(`alter table "host_payout_registration" drop constraint "FK_host_payout_registration_transaction";`);
    this.addSql(`alter table "earnings_reduction" drop constraint "FK_earnings_reduction_transaction";`);
    this.addSql(`alter table "earnings_posting" drop constraint "FK_earnings_posting_transaction";`);
    this.addSql(`alter table "host_offset" drop constraint "FK_host_offset_earnings_reduction";`);
    this.addSql(`alter table "earnings_posting_item" drop constraint "FK_earnings_posting_item_posting";`);
    this.addSql(`alter table "earnings_allocation" drop constraint "FK_earnings_allocation_posting_item";`);
    this.addSql(`alter table "delivery" drop constraint "FK_delivery_endpoint";`);
    this.addSql(`alter table "delivery_attempt" drop constraint "FK_delivery_attempt_delivery";`);
    this.addSql(`alter table "sandbox" drop constraint "FK_sandbox_workload";`);
    this.addSql(`alter table "machine_spot_check" drop constraint "FK_machine_spot_check_workload";`);
    this.addSql(`alter table "exposure" drop constraint "FK_exposure_workload";`);
    this.addSql(`alter table "workload_last_activity" drop constraint "FK_workload_last_activity_workload";`);
    this.addSql(`alter table "workload_metric_sample" drop constraint "FK_workload_metric_sample_workload";`);
    this.addSql(`alter table "workload_observed_status" drop constraint "FK_workload_observed_status_workload";`);
    this.addSql(`alter table "workload_placement" drop constraint "FK_workload_placement_workload";`);
    this.addSql(`alter table "secret_delivery_event" drop constraint "FK_secret_delivery_event_workload";`);
    this.addSql(`alter table "placement_price" drop constraint "FK_placement_price_workload";`);
    this.addSql(`alter table "workload_billable_usage" drop constraint "FK_workload_billable_usage_workload";`);
    this.addSql(`alter table "machine_reliability_event" drop constraint "FK_machine_reliability_event_workload";`);
    this.addSql(`alter table "workload_secret_binding" drop constraint "FK_workload_secret_binding_workload";`);
    this.addSql(`alter table "workload_secret_binding_set" drop constraint "FK_workload_secret_binding_set_workload";`);
    this.addSql(`alter table "sandbox_fork" drop constraint "sandbox_fork_parentId_fk";`);
    this.addSql(`alter table "sandbox_fork" drop constraint "sandbox_fork_childId_fk";`);
    this.addSql(`alter table "domain" drop constraint "FK_domain_sandbox";`);
    this.addSql(`alter table "ssh_access" drop constraint "ssh_access_sandboxId_fk";`);
    this.addSql(`alter table "public_port_reservation" drop constraint "FK_public_port_reservation_exposure";`);
    this.addSql(`alter table "exposure_reconciliation" drop constraint "FK_exposure_reconciliation_exposure";`);
    this.addSql(`alter table "exposure_backend" drop constraint "FK_exposure_backend_exposure";`);
    this.addSql(`alter table "exposure" drop constraint "FK_exposure_public_port_reservation";`);
    this.addSql(`alter table "service_port" drop constraint "FK_service_port_reservation";`);
    this.addSql(`alter table "ssh_access" drop constraint "FK_ssh_access_placement";`);
    this.addSql(`alter table "secret_delivery_event" drop constraint "FK_secret_delivery_event_placement";`);
    this.addSql(`alter table "placement_price" drop constraint "FK_placement_price_placement";`);
    this.addSql(`alter table "workload_billable_usage" drop constraint "FK_workload_billable_usage_placement";`);
    this.addSql(`alter table "machine_usage_receipt" drop constraint "FK_machine_usage_receipt_placement";`);
    this.addSql(`alter table "machine_reliability_event" drop constraint "FK_machine_reliability_event_placement";`);
    this.addSql(`alter table "exposure_backend" drop constraint "FK_exposure_backend_placement_fence";`);
    this.addSql(`alter table "early_session_failure" drop constraint "FK_early_session_failure_placement";`);
    this.addSql(`alter table "workload_usage_periods" drop constraint "FK_workload_usage_periods_placement";`);
    this.addSql(`alter table "workload_billable_usage" drop constraint "FK_workload_billable_usage_price";`);
    this.addSql(`alter table "placement_billing_authorization" drop constraint "FK_placement_billing_authorization_price";`);
    this.addSql(`alter table "payment_channel_charge" drop constraint "FK_payment_channel_charge_placement_price";`);
    this.addSql(`alter table "billing_line_item" drop constraint "FK_billing_line_item_price";`);
    this.addSql(`alter table "workload_usage_periods" drop constraint "FK_workload_usage_periods_price";`);
    this.addSql(`alter table "volume_usage_period" drop constraint "FK_volume_usage_period_payment_channel_charge";`);
    this.addSql(`alter table "earnings_allocation" drop constraint "FK_earnings_allocation_charge";`);
    this.addSql(`alter table "customer_refund_line" drop constraint "FK_customer_refund_line_charge";`);
    this.addSql(`alter table "billing_line_quarantine" drop constraint "FK_billing_line_quarantine_line";`);
    this.addSql(`alter table "billing_line_adjustment" drop constraint "billing_line_adjustment_lineItemId_fkey";`);
    this.addSql(`alter table "billing_evidence_bundle" drop constraint "FK_billing_evidence_bundle_line";`);
    this.addSql(`alter table "machine_usage_receipt" drop constraint "FK_machine_usage_receipt_predecessor";`);

    this.addSql(`drop table if exists "abuse_hostname" cascade;`);
    this.addSql(`drop table if exists "account_closure" cascade;`);
    this.addSql(`drop table if exists "api_idempotency_record" cascade;`);
    this.addSql(`drop trigger if exists "audit_log_immutable" on "audit_log";`);
    this.addSql(`drop function if exists "audit_log_audit_log_immutable_fn"();`);
    this.addSql(`drop table if exists "audit_log" cascade;`);
    this.addSql(`drop trigger if exists "billing_ledger_immutable" on "billing_ledger_account";`);
    this.addSql(`drop function if exists "billing_ledger_account_billing_ledger_immutable_fn"();`);
    this.addSql(`drop table if exists "billing_ledger_account" cascade;`);
    this.addSql(`drop trigger if exists "billing_ledger_transaction_balanced" on "billing_ledger_transaction";`);
    this.addSql(`drop function if exists "billing_ledger_transaction_billing_ledger_transaction_balanced_fn"();`);
    this.addSql(`drop trigger if exists "billing_ledger_immutable" on "billing_ledger_transaction";`);
    this.addSql(`drop function if exists "billing_ledger_transaction_billing_ledger_immutable_fn"();`);
    this.addSql(`drop table if exists "billing_ledger_transaction" cascade;`);
    this.addSql(`drop trigger if exists "billing_ledger_entry_balanced" on "billing_ledger_entry";`);
    this.addSql(`drop function if exists "billing_ledger_entry_billing_ledger_entry_balanced_fn"();`);
    this.addSql(`drop trigger if exists "billing_ledger_immutable" on "billing_ledger_entry";`);
    this.addSql(`drop function if exists "billing_ledger_entry_billing_ledger_immutable_fn"();`);
    this.addSql(`drop table if exists "billing_ledger_entry" cascade;`);
    this.addSql(`drop table if exists "build_info" cascade;`);
    this.addSql(`drop table if exists "collection_run" cascade;`);
    this.addSql(`drop table if exists "control_plane_liveness" cascade;`);
    this.addSql(`drop table if exists "deleted_account" cascade;`);
    this.addSql(`drop table if exists "network_edge" cascade;`);
    this.addSql(`drop table if exists "network_edge_session" cascade;`);
    this.addSql(`drop table if exists "edge_usage_checkpoint" cascade;`);
    this.addSql(`drop table if exists "escrow_account" cascade;`);
    this.addSql(`drop table if exists "escrow_auto_sweep" cascade;`);
    this.addSql(`drop table if exists "escrow_auto_top_up" cascade;`);
    this.addSql(`drop table if exists "escrow_contract_state" cascade;`);
    this.addSql(`drop table if exists "escrow_signer" cascade;`);
    this.addSql(`drop trigger if exists "legal_acceptance_immutable" on "legal_acceptance";`);
    this.addSql(`drop function if exists "legal_acceptance_legal_acceptance_immutable_fn"();`);
    this.addSql(`drop table if exists "legal_acceptance" cascade;`);
    this.addSql(`drop table if exists "log_chunk" cascade;`);
    this.addSql(`drop table if exists "log_reservation" cascade;`);
    this.addSql(`drop table if exists "machine_workload_outcome" cascade;`);
    this.addSql(`drop table if exists "managed_hostname" cascade;`);
    this.addSql(`drop table if exists "payment_history_channel" cascade;`);
    this.addSql(`drop table if exists "payment_history_claim_attempt" cascade;`);
    this.addSql(`drop table if exists "payment_history_fee_sweep" cascade;`);
    this.addSql(`drop table if exists "payment_history_host_settlement" cascade;`);
    this.addSql(`drop table if exists "payment_history_voucher" cascade;`);
    this.addSql(`drop table if exists "realtime_outbox_deduplication" cascade;`);
    this.addSql(`drop table if exists "realtime_outbox_event" cascade;`);
    this.addSql(`drop table if exists "sanctioned_party" cascade;`);
    this.addSql(`drop table if exists "sanctioned_address" cascade;`);
    this.addSql(`drop table if exists "sanctions_list_source" cascade;`);
    this.addSql(`drop table if exists "settings" cascade;`);
    this.addSql(`drop table if exists "settlement_chain_cursor" cascade;`);
    this.addSql(`drop table if exists "unmet_demand" cascade;`);
    this.addSql(`drop table if exists "user" cascade;`);
    this.addSql(`drop table if exists "twoFactor" cascade;`);
    this.addSql(`drop table if exists "template_bookmark" cascade;`);
    this.addSql(`drop table if exists "settlement_alert" cascade;`);
    this.addSql(`drop table if exists "session" cascade;`);
    this.addSql(`drop table if exists "passkey" cascade;`);
    this.addSql(`drop table if exists "organization" cascade;`);
    this.addSql(`drop table if exists "team_wallet" cascade;`);
    this.addSql(`drop table if exists "team_wallet_owner" cascade;`);
    this.addSql(`drop table if exists "tag" cascade;`);
    this.addSql(`drop table if exists "support_access_grant" cascade;`);
    this.addSql(`drop table if exists "storage_charge" cascade;`);
    this.addSql(`drop table if exists "ssh_known_host" cascade;`);
    this.addSql(`drop table if exists "ssh_key" cascade;`);
    this.addSql(`drop table if exists "snapshot" cascade;`);
    this.addSql(`drop table if exists "settlement_event" cascade;`);
    this.addSql(`drop table if exists "secret" cascade;`);
    this.addSql(`drop table if exists "secret_version" cascade;`);
    this.addSql(`drop table if exists "sanctions_subject" cascade;`);
    this.addSql(`drop table if exists "sanctions_case" cascade;`);
    this.addSql(`drop table if exists "sanctions_appeal" cascade;`);
    this.addSql(`drop table if exists "registry" cascade;`);
    this.addSql(`drop table if exists "project" cascade;`);
    this.addSql(`drop table if exists "project_tag" cascade;`);
    this.addSql(`drop table if exists "payment_wallet" cascade;`);
    this.addSql(`drop table if exists "payment_channel" cascade;`);
    this.addSql(`drop table if exists "payment_voucher" cascade;`);
    this.addSql(`drop table if exists "organization_suspension" cascade;`);
    this.addSql(`drop table if exists "organizationRole" cascade;`);
    this.addSql(`drop table if exists "organization_quota_increase_request" cascade;`);
    this.addSql(`drop table if exists "organization_quota" cascade;`);
    this.addSql(`drop table if exists "organization_limits" cascade;`);
    this.addSql(`drop table if exists "organization_funding" cascade;`);
    this.addSql(`drop table if exists "organization_egress_month" cascade;`);
    this.addSql(`drop table if exists "notification_channel" cascade;`);
    this.addSql(`drop table if exists "machine" cascade;`);
    this.addSql(`drop table if exists "supplier_account" cascade;`);
    this.addSql(`drop table if exists "snapshot_machine" cascade;`);
    this.addSql(`drop table if exists "machine_threshold" cascade;`);
    this.addSql(`drop table if exists "machine_snapshot_target" cascade;`);
    this.addSql(`drop table if exists "machine_session" cascade;`);
    this.addSql(`drop trigger if exists "machine_revocation_record" on "machine_revocation";`);
    this.addSql(`drop function if exists "machine_revocation_machine_revocation_record_fn"();`);
    this.addSql(`drop table if exists "machine_revocation" cascade;`);
    this.addSql(`drop table if exists "machine_public_address" cascade;`);
    this.addSql(`drop table if exists "machine_observation" cascade;`);
    this.addSql(`drop table if exists "machine_host_key" cascade;`);
    this.addSql(`drop table if exists "machine_health_gap" cascade;`);
    this.addSql(`drop table if exists "machine_fingerprint_component" cascade;`);
    this.addSql(`drop table if exists "machine_edge_binding" cascade;`);
    this.addSql(`drop table if exists "machine_connection_coverage" cascade;`);
    this.addSql(`drop table if exists "machine_benchmark" cascade;`);
    this.addSql(`drop table if exists "machine_assessment" cascade;`);
    this.addSql(`drop table if exists "job" cascade;`);
    this.addSql(`drop table if exists "machine_qualification_challenge" cascade;`);
    this.addSql(`drop table if exists "machine_qualification_evidence" cascade;`);
    this.addSql(`drop table if exists "log_volume" cascade;`);
    this.addSql(`drop table if exists "host_tax_profile" cascade;`);
    this.addSql(`drop trigger if exists "host_tax_form_immutable" on "host_tax_form";`);
    this.addSql(`drop function if exists "host_tax_form_host_tax_form_immutable_fn"();`);
    this.addSql(`drop table if exists "host_tax_form" cascade;`);
    this.addSql(`drop trigger if exists "host_tax_year_filed_guard" on "host_tax_year";`);
    this.addSql(`drop function if exists "host_tax_year_host_tax_year_filed_guard_fn"();`);
    this.addSql(`drop table if exists "host_tax_year" cascade;`);
    this.addSql(`drop trigger if exists "host_tax_filing_chain_guard" on "host_tax_filing";`);
    this.addSql(`drop function if exists "host_tax_filing_host_tax_filing_chain_guard_fn"();`);
    this.addSql(`drop trigger if exists "host_tax_filing_immutable" on "host_tax_filing";`);
    this.addSql(`drop function if exists "host_tax_filing_host_tax_filing_immutable_fn"();`);
    this.addSql(`drop table if exists "host_tax_filing" cascade;`);
    this.addSql(`drop table if exists "host_profile" cascade;`);
    this.addSql(`drop table if exists "destination" cascade;`);
    this.addSql(`drop table if exists "backup_purge" cascade;`);
    this.addSql(`drop table if exists "delivery_message" cascade;`);
    this.addSql(`drop table if exists "delegated_signer" cascade;`);
    this.addSql(`drop table if exists "signature_audit" cascade;`);
    this.addSql(`drop table if exists "database_certificate_authority" cascade;`);
    this.addSql(`drop trigger if exists "billing_tax_evidence_insert_only" on "billing_tax_evidence";`);
    this.addSql(`drop function if exists "billing_tax_evidence_billing_tax_evidence_insert_only_fn"();`);
    this.addSql(`drop table if exists "billing_tax_evidence" cascade;`);
    this.addSql(`drop table if exists "billing_receipt" cascade;`);
    this.addSql(`drop trigger if exists "billing_profile_tax_evidence" on "billing_profile";`);
    this.addSql(`drop function if exists "billing_profile_billing_profile_tax_evidence_fn"();`);
    this.addSql(`drop table if exists "billing_profile" cascade;`);
    this.addSql(`drop table if exists "billing_budget_version" cascade;`);
    this.addSql(`drop table if exists "billing_budget" cascade;`);
    this.addSql(`drop table if exists "auto_sweep" cascade;`);
    this.addSql(`drop table if exists "apikey" cascade;`);
    this.addSql(`drop table if exists "api_key_budget" cascade;`);
    this.addSql(`drop table if exists "ofac_report" cascade;`);
    this.addSql(`drop table if exists "sanctions_rejection" cascade;`);
    this.addSql(`drop table if exists "member" cascade;`);
    this.addSql(`drop table if exists "member_access" cascade;`);
    this.addSql(`drop trigger if exists "machine_price_card_immutable" on "machine_price_card";`);
    this.addSql(`drop function if exists "machine_price_card_machine_price_card_immutable_fn"();`);
    this.addSql(`drop table if exists "machine_price_card" cascade;`);
    this.addSql(`drop table if exists "machine_listing" cascade;`);
    this.addSql(`drop table if exists "invitation" cascade;`);
    this.addSql(`drop table if exists "git_provider" cascade;`);
    this.addSql(`drop table if exists "environment" cascade;`);
    this.addSql(`drop table if exists "customer_refund" cascade;`);
    this.addSql(`drop trigger if exists "consumption_tax_insert_only" on "consumption_tax_remittance";`);
    this.addSql(`drop function if exists "consumption_tax_remittance_consumption_tax_insert_only_fn"();`);
    this.addSql(`drop table if exists "consumption_tax_remittance" cascade;`);
    this.addSql(`drop trigger if exists "consumption_tax_insert_only" on "consumption_tax_filing";`);
    this.addSql(`drop function if exists "consumption_tax_filing_consumption_tax_insert_only_fn"();`);
    this.addSql(`drop table if exists "consumption_tax_filing" cascade;`);
    this.addSql(`drop table if exists "blocked_property_batch" cascade;`);
    this.addSql(`drop table if exists "auto_top_up" cascade;`);
    this.addSql(`drop table if exists "account" cascade;`);
    this.addSql(`drop table if exists "abuse_case" cascade;`);
    this.addSql(`drop table if exists "abuse_report" cascade;`);
    this.addSql(`drop table if exists "abuse_evidence" cascade;`);
    this.addSql(`drop table if exists "abuse_case_action" cascade;`);
    this.addSql(`drop table if exists "abuse_appeal" cascade;`);
    this.addSql(`drop table if exists "verification_review" cascade;`);
    this.addSql(`drop table if exists "banned_hardware" cascade;`);
    this.addSql(`drop table if exists "volume" cascade;`);
    this.addSql(`drop table if exists "stale_volume_copy" cascade;`);
    this.addSql(`drop table if exists "service" cascade;`);
    this.addSql(`drop table if exists "suspension_stopped_service" cascade;`);
    this.addSql(`drop table if exists "service_tag" cascade;`);
    this.addSql(`drop table if exists "service_rollout" cascade;`);
    this.addSql(`drop table if exists "service_request_metric" cascade;`);
    this.addSql(`drop table if exists "service_redirect" cascade;`);
    this.addSql(`drop table if exists "service_reachability" cascade;`);
    this.addSql(`drop table if exists "service_patch" cascade;`);
    this.addSql(`drop table if exists "service_mount" cascade;`);
    this.addSql(`drop table if exists "service_maintenance" cascade;`);
    this.addSql(`drop table if exists "service_basic_auth" cascade;`);
    this.addSql(`drop table if exists "service_backup" cascade;`);
    this.addSql(`drop table if exists "schedule" cascade;`);
    this.addSql(`drop table if exists "preview_deployment" cascade;`);
    this.addSql(`drop table if exists "database" cascade;`);
    this.addSql(`drop table if exists "compose" cascade;`);
    this.addSql(`drop table if exists "application" cascade;`);
    this.addSql(`drop table if exists "machine_volume_reading" cascade;`);
    this.addSql(`drop table if exists "volume_archive" cascade;`);
    this.addSql(`drop table if exists "deployment" cascade;`);
    this.addSql(`drop table if exists "rollback" cascade;`);
    this.addSql(`drop table if exists "deployment_command" cascade;`);
    this.addSql(`drop table if exists "build" cascade;`);
    this.addSql(`drop table if exists "volume_backup" cascade;`);
    this.addSql(`drop table if exists "wallet_transaction" cascade;`);
    this.addSql(`drop table if exists "settlement_transaction" cascade;`);
    this.addSql(`drop table if exists "host_withdrawal" cascade;`);
    this.addSql(`drop table if exists "host_payout_registration" cascade;`);
    this.addSql(`drop table if exists "earnings_reduction" cascade;`);
    this.addSql(`drop table if exists "host_offset" cascade;`);
    this.addSql(`drop table if exists "earnings_posting" cascade;`);
    this.addSql(`drop table if exists "earnings_posting_item" cascade;`);
    this.addSql(`drop table if exists "webhook_endpoint" cascade;`);
    this.addSql(`drop table if exists "delivery" cascade;`);
    this.addSql(`drop table if exists "delivery_attempt" cascade;`);
    this.addSql(`drop table if exists "workload" cascade;`);
    this.addSql(`drop table if exists "sandbox" cascade;`);
    this.addSql(`drop table if exists "sandbox_fork" cascade;`);
    this.addSql(`drop table if exists "domain" cascade;`);
    this.addSql(`drop table if exists "machine_spot_check" cascade;`);
    this.addSql(`drop table if exists "exposure" cascade;`);
    this.addSql(`drop table if exists "public_port_reservation" cascade;`);
    this.addSql(`drop table if exists "service_port" cascade;`);
    this.addSql(`drop table if exists "exposure_reconciliation" cascade;`);
    this.addSql(`drop table if exists "workload_connection_record" cascade;`);
    this.addSql(`drop table if exists "workload_last_activity" cascade;`);
    this.addSql(`drop table if exists "workload_metric_sample" cascade;`);
    this.addSql(`drop table if exists "workload_observed_status" cascade;`);
    this.addSql(`drop table if exists "workload_placement" cascade;`);
    this.addSql(`drop table if exists "ssh_access" cascade;`);
    this.addSql(`drop table if exists "secret_delivery_event" cascade;`);
    this.addSql(`drop table if exists "placement_price" cascade;`);
    this.addSql(`drop table if exists "workload_billable_usage" cascade;`);
    this.addSql(`drop table if exists "placement_billing_authorization" cascade;`);
    this.addSql(`drop table if exists "payment_channel_charge" cascade;`);
    this.addSql(`drop table if exists "volume_usage_period" cascade;`);
    this.addSql(`drop table if exists "earnings_allocation" cascade;`);
    this.addSql(`drop table if exists "customer_refund_line" cascade;`);
    this.addSql(`drop table if exists "billing_line_item" cascade;`);
    this.addSql(`drop table if exists "billing_line_quarantine" cascade;`);
    this.addSql(`drop table if exists "billing_line_adjustment" cascade;`);
    this.addSql(`drop table if exists "billing_evidence_bundle" cascade;`);
    this.addSql(`drop table if exists "machine_usage_receipt" cascade;`);
    this.addSql(`drop table if exists "machine_reliability_event" cascade;`);
    this.addSql(`drop table if exists "exposure_backend" cascade;`);
    this.addSql(`drop table if exists "early_session_failure" cascade;`);
    this.addSql(`drop table if exists "workload_secret_binding" cascade;`);
    this.addSql(`drop table if exists "workload_secret_binding_set" cascade;`);
    this.addSql(`drop table if exists "workload_usage_periods" cascade;`);

    this.addSql(`drop type "continent_enum";`);
    this.addSql(`drop type "user_role_enum";`);
    this.addSql(`drop type "user_access_status_enum";`);
    this.addSql(`drop type "user_onboarding_goal_enum";`);
    this.addSql(`drop type "user_onboarding_step_enum";`);
    this.addSql(`drop type "snapshot_state_enum";`);
    this.addSql(`drop type "machine_state_enum";`);
    this.addSql(`drop type "snapshot_machine_state_enum";`);
    this.addSql(`drop type "machine_snapshot_target_reason_enum";`);
    this.addSql(`drop type "job_status_enum";`);
    this.addSql(`drop type "job_resourcetype_enum";`);
    this.addSql(`drop type "job_projection_status_enum";`);
    this.addSql(`drop type "workload_owner_kind_enum";`);
    this.addSql(`drop type "volume_backup_state_enum";`);
    this.addSql(`drop type "volume_state_enum";`);
    this.addSql(`drop type "workload_mode_enum";`);
    this.addSql(`drop type "workload_state_enum";`);
    this.addSql(`drop type "workload_desiredstate_enum";`);
    this.addSql(`drop type "workload_termination_reason_enum";`);
    this.addSql(`drop type "workload_backupstate_enum";`);
    this.addSql(`drop type "workload_lifecycle_enum";`);
    this.addSql(`drop type "workload_runtime_state_enum";`);
    this.addSql(`drop extension if exists "pg_trgm";`);
  }

}
