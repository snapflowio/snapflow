/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const CHARGE_COLLECTED_SUPPLY_SQL = `LEAST(charge."supplyCostMicroUsd", charge."collectedMicroUsd" - charge."supplyReleasedMicroUsd")`;

export const CHARGE_IS_POSTABLE_SQL = `charge."hostAddress" IS NOT NULL
	AND charge."postedMicroUsd" < ${CHARGE_COLLECTED_SUPPLY_SQL}`;

export const CHARGE_POSTABLE_SQL = `${CHARGE_COLLECTED_SUPPLY_SQL} - charge."postedMicroUsd"`;

export const CHARGE_HOST_CLAIM_SQL = `LEAST(charge."supplyCostMicroUsd", GREATEST(charge."priceMicroUsd", 0) - charge."writtenOffMicroUsd" - charge."supplyReleasedMicroUsd")`;

export const CHARGE_IS_UNPOSTED_SQL = `charge."postedMicroUsd" < ${CHARGE_HOST_CLAIM_SQL}`;

export const CHARGE_UNPOSTED_SQL = `${CHARGE_HOST_CLAIM_SQL} - charge."postedMicroUsd"`;

export const CHANNEL_PREPAID_SQL = `GREATEST(channel."claimedMicroUsd" + channel."creditedMicroUsd" - channel."allocatedMicroUsd", 0)`;

export const CHARGE_IS_UNCOVERED_SQL = `charge."collectedMicroUsd" + charge."writtenOffMicroUsd" < charge."priceMicroUsd"`;

export const CHARGE_UNCOVERED_SQL = `charge."priceMicroUsd" - charge."collectedMicroUsd" - charge."writtenOffMicroUsd"`;

export function chargeFundedUnpostedSql(signedCoverSql: string): string {
	return `GREATEST(LEAST(charge."supplyCostMicroUsd", charge."collectedMicroUsd" + ${signedCoverSql} - charge."supplyReleasedMicroUsd") - charge."postedMicroUsd", 0)`;
}
