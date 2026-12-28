/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export enum BuildErrorCode {
	FAILED = 'build_failed',
	TIMED_OUT = 'build_timed_out',
	NO_CAPACITY = 'build_no_capacity',
	RESERVATION_ENDED = 'build_reservation_ended',
}
