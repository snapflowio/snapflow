/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum WorkloadStopCause {
	PRICE_ABOVE_MAXIMUM = 'price_above_maximum',
	HOST_TERMS = 'host_terms',
	PREEMPTED = 'preempted',
	HOST_STOPPED_GPU = 'host_stopped_gpu',
	MACHINE_HELD = 'machine_held',
}
