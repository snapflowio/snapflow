/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { ListingVisibility } from '../../enums/listing-visibility.enum';
import { MarketplaceErrorCode } from '../../enums/marketplace-error-code.enum';

export interface ListingFacts {
	hasPriceCard: boolean;
	payoutPinned: boolean;
	sanctionsCaseOpen: boolean;
	hostTermsAccepted: boolean;
	restricted: boolean;
}

export function listingTransitionError(
	target: { visibility: ListingVisibility },
	facts: ListingFacts
): MarketplaceErrorCode | null {
	if (target.visibility !== ListingVisibility.PUBLIC) return null;
	if (!facts.hasPriceCard) return MarketplaceErrorCode.PRICE_CARD_REQUIRED;
	if (!facts.payoutPinned) return MarketplaceErrorCode.PAYOUT_NOT_PINNED;
	if (facts.sanctionsCaseOpen) return MarketplaceErrorCode.SANCTIONS_CASE_OPEN;
	if (!facts.hostTermsAccepted) return MarketplaceErrorCode.HOST_TERMS_REQUIRED;
	return facts.restricted ? MarketplaceErrorCode.MACHINE_RESTRICTED : null;
}
