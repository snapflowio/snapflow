/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const MINIMUM_EGRESS_BANDWIDTH_BPS = 512 * 1024;
export const MAXIMUM_EGRESS_BANDWIDTH_BPS = 32 * 1000 * 1000 * 1000;
export const NETWORK_ALLOW_LIST_EXAMPLE_ENTRY = '1.1.1.0/24';
export const NETWORK_ALLOW_LIST_EXAMPLE = `${NETWORK_ALLOW_LIST_EXAMPLE_ENTRY},8.8.8.0/24`;
