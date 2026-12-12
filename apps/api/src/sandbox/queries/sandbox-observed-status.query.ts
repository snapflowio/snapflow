/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const STORE_OBSERVED_STATUS_SQL = `
insert into "sandbox_observed_status" ("sandboxId", "machineId", "assignmentGeneration", "observedSpecGeneration", "state", "errorReason", "recoverable", "daemonVersion", "forkDiskGib", "workloadReadyAt", "observedAt", "receivedAt")
values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
on conflict ("sandboxId") do update set
	"machineId" = excluded."machineId",
	"assignmentGeneration" = excluded."assignmentGeneration",
	"observedSpecGeneration" = excluded."observedSpecGeneration",
	"state" = excluded."state",
	"errorReason" = excluded."errorReason",
	"recoverable" = excluded."recoverable",
	"daemonVersion" = excluded."daemonVersion",
	"forkDiskGib" = excluded."forkDiskGib",
	"workloadReadyAt" = excluded."workloadReadyAt",
	"observedAt" = excluded."observedAt",
	"receivedAt" = excluded."receivedAt"
where ("sandbox_observed_status"."assignmentGeneration", "sandbox_observed_status"."observedSpecGeneration", "sandbox_observed_status"."observedAt")
	<= (excluded."assignmentGeneration", excluded."observedSpecGeneration", excluded."observedAt")
	and ("sandbox_observed_status"."machineId", "sandbox_observed_status"."assignmentGeneration", "sandbox_observed_status"."observedSpecGeneration", "sandbox_observed_status"."state", "sandbox_observed_status"."errorReason", "sandbox_observed_status"."recoverable", "sandbox_observed_status"."daemonVersion", "sandbox_observed_status"."forkDiskGib", "sandbox_observed_status"."workloadReadyAt")
	is distinct from (excluded."machineId", excluded."assignmentGeneration", excluded."observedSpecGeneration", excluded."state", excluded."errorReason", excluded."recoverable", excluded."daemonVersion", excluded."forkDiskGib", excluded."workloadReadyAt")`;
