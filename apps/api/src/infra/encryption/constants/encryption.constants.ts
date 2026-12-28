/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const ENCRYPTION_ALGORITHM = 'aes-256-gcm';
export const ENCRYPTION_ENCODING = 'base64';
export const ENCRYPTION_KEY_BYTES = 32;
export const ENCRYPTION_NONCE_BYTES = 12;
export const ENCRYPTION_AUTH_TAG_BYTES = 16;
export const ENCRYPTION_ENVELOPE_VERSION = 1;
export const ENCRYPTION_KEYRING_MAXIMUM_BYTES = 64 * 1_024;
export const ENCRYPTION_KEY_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;
export const ENCRYPTION_RECORD_KIND_PATTERN = /^[a-z][a-z0-9._-]{0,127}$/;
export const ENCRYPTION_WRAP_DOMAIN = 'snapflow.envelope-data-key';
export const DETERMINISTIC_HMAC_DOMAIN = 'snapflow.deterministic-hmac';

export const SIGNED_LINK_TOKEN = {
	DOMAIN: 'snapflow.signed-link',
	SEPARATOR: '~',
	TEXT_ENCODING: 'utf8',
	TOKEN_ENCODING: 'base64url',
} as const;

export const ENCRYPTED_RECORD_KIND = {
	VOLUME_BACKUP_DATA_KEY: 'volume-backup-data-key',
	WORKLOAD_SECRET_VALUE: 'workload-secret-value',
	WORKLOAD_SECRET_ENV: 'workload-secret-env',
	JOB_COMMAND_ENV: 'job-command-env',
	JOB_BUILD_INPUTS: 'job-build-inputs',
	REPOSITORY_BROWSE_RESULT: 'repository-browse-result',
	API_IDEMPOTENCY_RESPONSE: 'api-idempotency-response',
	WEBHOOK_SIGNING_SECRET: 'webhook-signing-secret',
	REGISTRY_PASSWORD: 'registry-password',
	PROJECT_ENV: 'project-env',
	ENVIRONMENT_ENV: 'environment-env',
	SERVICE_ENV: 'service-env',
	SERVICE_BUILD_ARGS: 'service-build-args',
	SERVICE_BUILD_SECRETS: 'service-build-secrets',
	SERVICE_PREVIEW_ENV: 'service-preview-env',
	SERVICE_PREVIEW_BUILD_ARGS: 'service-preview-build-args',
	SERVICE_PREVIEW_BUILD_SECRETS: 'service-preview-build-secrets',
	SERVICE_REGISTRY_PASSWORD: 'service-registry-password',
	SERVICE_DATABASE_PASSWORD: 'service-database-password',
	SERVICE_DATABASE_ROOT_PASSWORD: 'service-database-root-password',
	SERVICE_DATABASE_PENDING_PASSWORD: 'service-database-pending-password',
	SERVICE_DATABASE_TLS_KEY: 'service-database-tls-key',
	DATABASE_CERTIFICATE_AUTHORITY_KEY: 'database-certificate-authority-key',
	SERVICE_COMPOSE_FILE: 'service-compose-file',
	SERVICE_COMPOSE_NORMALIZED: 'service-compose-normalized',
	SERVICE_DEPLOYED_CONFIG: 'service-deployed-config',
	SERVICE_ROLLOUT_RELEASE: 'service-rollout-release',
	SERVICE_ROLLOUT_PREVIOUS: 'service-rollout-previous',
	SERVICE_MOUNT_CONTENT: 'service-mount-content',
	SERVICE_PATCH_CONTENT: 'service-patch-content',
	SERVICE_BACKUP_DATABASE_PASSWORD: 'service-backup-database-password',
	ROLLBACK_CONFIG: 'rollback-config',
	NOTIFICATION_CHANNEL_CONFIG: 'notification-channel-config',
	DESTINATION_CREDENTIALS: 'destination-credentials',
	DESTINATION_ENCRYPTION_KEY: 'destination-encryption-key',
	DESTINATION_FILE_KEY: 'destination-file-key',
	SSH_PRIVATE_KEY: 'ssh-private-key',
	GIT_PROVIDER_CREDENTIALS: 'git-provider-credentials',
	GIT_PROVIDER_TOKENS: 'git-provider-tokens',
	BILLING_TAX_ID: 'billing-tax-id',
} as const;

export type EncryptedRecordKind =
	(typeof ENCRYPTED_RECORD_KIND)[keyof typeof ENCRYPTED_RECORD_KIND];
