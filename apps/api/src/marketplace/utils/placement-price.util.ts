/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { MachineListing } from '../entities/machine-listing.entity';
import { ListingVisibility } from '../enums/listing-visibility.enum';
import { MachineUnavailableReason } from '../enums/machine-unavailable-reason.enum';

export type PricedListing = Pick<
	MachineListing,
	'visibility' | 'currentPriceCardId'
>;

interface OfferedPriceTerms {
	priceCardId: string;
}

export type PriceTermsResult =
	| { terms: OfferedPriceTerms; unavailableReason: null }
	| { terms: null; unavailableReason: MachineUnavailableReason };

export function repricedPriceTerms({
	currentPriceCardId,
}: PricedListing): PriceTermsResult {
	return currentPriceCardId
		? {
				terms: { priceCardId: currentPriceCardId },
				unavailableReason: null,
			}
		: {
				terms: null,
				unavailableReason: MachineUnavailableReason.NOT_OFFERED,
			};
}

export function openingPriceTerms(listing: PricedListing): PriceTermsResult {
	return repricedPriceTerms({
		...listing,
		currentPriceCardId:
			listing.visibility === ListingVisibility.PUBLIC
				? listing.currentPriceCardId
				: null,
	});
}
