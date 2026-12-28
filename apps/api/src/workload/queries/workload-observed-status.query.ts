/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const STORE_OBSERVED_STATUS_SQL = `
insert into "workload_observed_status" ("workloadId", "machineId", "assignmentGeneration", "observedSpecGeneration", "state", "errorReason", "recoverable", "daemonVersion", "forkDiskGib", "workloadReadyAt", "terminatedAt", "containers", "observedAt", "receivedAt")
values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, ?, ?)
on conflict ("workloadId") do update set
	"machineId" = excluded."machineId",
	"assignmentGeneration" = excluded."assignmentGeneration",
	"observedSpecGeneration" = excluded."observedSpecGeneration",
	"state" = excluded."state",
	"errorReason" = excluded."errorReason",
	"recoverable" = excluded."recoverable",
	"daemonVersion" = excluded."daemonVersion",
	"forkDiskGib" = excluded."forkDiskGib",
	"workloadReadyAt" = excluded."workloadReadyAt",
	"terminatedAt" = excluded."terminatedAt",
	"containers" = excluded."containers",
	"observedAt" = excluded."observedAt",
	"receivedAt" = excluded."receivedAt"
where ("workload_observed_status"."assignmentGeneration", "workload_observed_status"."observedSpecGeneration", "workload_observed_status"."observedAt")
	<= (excluded."assignmentGeneration", excluded."observedSpecGeneration", excluded."observedAt")
	and ("workload_observed_status"."machineId", "workload_observed_status"."assignmentGeneration", "workload_observed_status"."observedSpecGeneration", "workload_observed_status"."state", "workload_observed_status"."errorReason", "workload_observed_status"."recoverable", "workload_observed_status"."daemonVersion", "workload_observed_status"."forkDiskGib", "workload_observed_status"."workloadReadyAt", "workload_observed_status"."terminatedAt", "workload_observed_status"."containers")
	is distinct from (excluded."machineId", excluded."assignmentGeneration", excluded."observedSpecGeneration", excluded."state", excluded."errorReason", excluded."recoverable", excluded."daemonVersion", excluded."forkDiskGib", excluded."workloadReadyAt", excluded."terminatedAt", excluded."containers")`;
