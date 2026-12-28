/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { JobType } from '../enums/job-type.enum';
import { ResourceType } from '../enums/resource-type.enum';

interface JobTypeMap {
	[JobType.CREATE_WORKLOAD_BACKUP]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.BACKUP_VOLUMES]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.BACKUP_DETACHED_VOLUME]: {
		resourceType: [ResourceType.VOLUME];
	};
	[JobType.BUILD_IMAGE]: {
		resourceType: [ResourceType.WORKLOAD, ResourceType.SNAPSHOT];
	};
	[JobType.PREPARE_COMPOSE]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.PUBLISH_SNAPSHOT]: {
		resourceType: [ResourceType.SNAPSHOT];
	};
	[JobType.INSPECT_SNAPSHOT_IN_REGISTRY]: {
		resourceType: [ResourceType.SNAPSHOT];
	};
	[JobType.SNAPSHOT_WORKLOAD]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.DELETE_VOLUME]: {
		resourceType: [ResourceType.VOLUME];
	};
	[JobType.RESIZE_VOLUME]: {
		resourceType: [ResourceType.VOLUME];
	};
	[JobType.RESTORE_VOLUME]: {
		resourceType: [ResourceType.VOLUME];
	};
	[JobType.QUALIFY_MACHINE]: {
		resourceType: [ResourceType.MACHINE];
	};
	[JobType.BENCHMARK_MACHINE]: {
		resourceType: [ResourceType.MACHINE];
	};
	[JobType.FREE_DISK_SPACE]: {
		resourceType: [ResourceType.MACHINE];
	};
	[JobType.RESTART_CONTAINER]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.RUN_COMMAND]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.EXEC_TO_OBJECT]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.EXEC_FROM_OBJECT]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.ARCHIVE_TO_OBJECT]: {
		resourceType: [ResourceType.WORKLOAD];
	};
	[JobType.EXTRACT_FROM_OBJECT]: {
		resourceType: [ResourceType.WORKLOAD];
	};
}

export type ResourceTypeForJobType<T extends JobType> =
	JobTypeMap[T]['resourceType'][number];
