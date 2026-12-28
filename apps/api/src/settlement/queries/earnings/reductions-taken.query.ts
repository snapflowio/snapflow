/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const HOST_REDUCTIONS_TAKEN_SQL = `SELECT reduction."hostOrganizationId" AS id,
		SUM(reduction."reducedMicroUsd") AS amount
	FROM earnings_reduction reduction
	WHERE reduction."settledAt" >= ? AND reduction."settledAt" < ?
	GROUP BY reduction."hostOrganizationId"`;
