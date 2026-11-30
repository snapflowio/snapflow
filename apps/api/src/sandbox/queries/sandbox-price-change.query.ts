/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const CHANGED_PRICES_SQL = `SELECT price.id
	FROM placement_price price
	JOIN machine_listing listing ON listing."machineId" = price."machineId"
	JOIN machine_price_card card ON card.id = listing."currentPriceCardId"
	JOIN sandbox ON sandbox.id = price."sandboxId"
	WHERE price."endedAt" IS NULL
	  AND price."priceCardId" IS NOT NULL
	  AND listing."currentPriceCardId" <> price."priceCardId"
	  AND (price."priceIncreaseAt" IS NULL
	    OR price."priceIncreaseAt" <= now()
	    OR price."priceIncreaseCardId" <> listing."currentPriceCardId"
	    OR sandbox.state <> ?)
	  AND (price."repriceRetryAt" IS NULL OR price."repriceRetryAt" <= now())
	  AND (price."wholeMachine"
	    OR (price.cpu <= card.vcpu AND price."memoryGib" <= card."memoryGib"
	      AND price.gpu <= card."gpuCount")
	    OR (sandbox.state = ? AND sandbox."desiredState" = ?))
	  AND (?::uuid IS NULL OR price.id > ?::uuid)
	ORDER BY price.id
	LIMIT ?`;
