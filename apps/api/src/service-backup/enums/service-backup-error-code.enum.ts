/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum ServiceBackupErrorCode {
	NOT_FOUND = 'service_backup_not_found',
	ENGINE_UNSUPPORTED = 'service_backup_engine_unsupported',
	ENGINE_REQUIRED = 'service_backup_engine_required',
	SERVICE_UNSUPPORTED = 'service_backup_service_unsupported',
	SERVICE_NAME_REQUIRED = 'service_backup_service_name_required',
	SELECTION_UNSUPPORTED = 'service_backup_selection_unsupported',
	COMPOSE_SERVICE_NOT_DEPLOYED = 'service_backup_compose_service_not_deployed',
	CREDENTIALS_MISSING = 'service_backup_credentials_missing',
	DATABASE_REQUIRED = 'service_backup_database_required',
	DATABASE_NAME_INVALID = 'service_backup_database_name_invalid',
	DUMP_FORMAT = 'database_dump_format',
	DUMP_TRUNCATED = 'database_dump_truncated',
	DUMP_SEVERAL_DATABASES = 'database_dump_several_databases',
	IMPORT_TOO_LARGE = 'database_import_too_large',
	IMPORT_STORAGE_FULL = 'database_import_storage_full',
	IMPORT_NOT_UPLOADED = 'database_import_not_uploaded',
}
