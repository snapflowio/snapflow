/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export enum JobType {
	CREATE_WORKLOAD_BACKUP = 'create_workload_backup',
	BACKUP_VOLUMES = 'backup_volumes',
	BACKUP_DETACHED_VOLUME = 'backup_detached_volume',
	BUILD_IMAGE = 'build_image',
	PREPARE_COMPOSE = 'prepare_compose',
	PUBLISH_SNAPSHOT = 'publish_snapshot',
	INSPECT_SNAPSHOT_IN_REGISTRY = 'inspect_snapshot_in_registry',
	SNAPSHOT_WORKLOAD = 'snapshot_workload',
	DELETE_VOLUME = 'delete_volume',
	RESIZE_VOLUME = 'resize_volume',
	RESTORE_VOLUME = 'restore_volume',
	QUALIFY_MACHINE = 'qualify_machine',
	BENCHMARK_MACHINE = 'benchmark_machine',
	FREE_DISK_SPACE = 'free_disk_space',
	RESTART_CONTAINER = 'restart_container',
	RUN_COMMAND = 'run_command',
	EXEC_TO_OBJECT = 'exec_to_object',
	EXEC_FROM_OBJECT = 'exec_from_object',
	ARCHIVE_TO_OBJECT = 'archive_to_object',
	EXTRACT_FROM_OBJECT = 'extract_from_object',
}

export const jobTypeSchema = contract('JobType', z.enum(JobType));

export const BACKUP_JOB_TYPES: readonly JobType[] = [
	JobType.CREATE_WORKLOAD_BACKUP,
	JobType.BACKUP_VOLUMES,
];

export const WORKLOAD_COMMAND_JOB_TYPES: readonly JobType[] = [
	JobType.RUN_COMMAND,
	JobType.EXEC_TO_OBJECT,
	JobType.EXEC_FROM_OBJECT,
	JobType.ARCHIVE_TO_OBJECT,
	JobType.EXTRACT_FROM_OBJECT,
];

export const LOGGED_JOB_TYPES: readonly JobType[] = [
	JobType.BUILD_IMAGE,
	JobType.PREPARE_COMPOSE,
	JobType.RUN_COMMAND,
	JobType.EXEC_TO_OBJECT,
	JobType.EXEC_FROM_OBJECT,
];

export const CONCURRENT_JOB_TYPES: readonly JobType[] = [
	...BACKUP_JOB_TYPES,
	...WORKLOAD_COMMAND_JOB_TYPES,
	JobType.RESTART_CONTAINER,
];

export const VOLUME_BACKUP_JOB_TYPES: readonly JobType[] = [
	...BACKUP_JOB_TYPES,
	JobType.BACKUP_DETACHED_VOLUME,
];
