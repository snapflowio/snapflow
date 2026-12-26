/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const ServiceEvents = {
	DELETING: 'service.deleting',
	DUPLICATED: 'service.duplicated',
	REPLICAS_CHANGED: 'service.replicas-changed',
	RUNTIME_STATE_CHANGED: 'service.runtime-state-changed',
	ROUTING_CHANGED: 'service.routing-changed',
	RELEASED: 'service.released',
	RETIRING: 'service.retiring',
} as const;
