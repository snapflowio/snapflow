/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * SPDX-License-Identifier: Apache-2.0
 */

export const REALTIME_TOPIC = {
	FUNDING_NOTICE: 'billing.funding.notice',
	MACHINE_CREATED: 'machine.created',
	MACHINE_STATE_UPDATED: 'machine.state.updated',
	MACHINE_UNSCHEDULABLE_UPDATED: 'machine.unschedulable.updated',
	SANDBOX_CREATED: 'sandbox.created',
	SANDBOX_DESIRED_STATE_UPDATED: 'sandbox.desired-state.updated',
	SANDBOX_PRICE_INCREASE_SCHEDULED: 'sandbox.price.increase-scheduled',
	SANDBOX_STATE_UPDATED: 'sandbox.state.updated',
	SNAPSHOT_CREATED: 'snapshot.created',
	SNAPSHOT_REMOVED: 'snapshot.removed',
	SNAPSHOT_STATE_UPDATED: 'snapshot.state.updated',
	VOLUME_CREATED: 'volume.created',
	VOLUME_LAST_USED_AT_UPDATED: 'volume.lastUsedAt.updated',
	VOLUME_STATE_UPDATED: 'volume.state.updated',
} as const;

export type RealtimeTopic =
	(typeof REALTIME_TOPIC)[keyof typeof REALTIME_TOPIC];
