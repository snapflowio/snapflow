/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SanctionedPlace } from '@/config/sanctioned-regions';
import { LegalContentLayout } from './legal-content-layout';

interface SanctionsPageProps {
	countries: readonly SanctionedPlace[];
	subdivisions: readonly SanctionedPlace[];
}

function PlaceList({ places }: { places: readonly SanctionedPlace[] }) {
	return (
		<ul>
			{places.map((place) => (
				<li key={place.code}>{place.name}</li>
			))}
		</ul>
	);
}

export function SanctionsPage({ countries, subdivisions }: SanctionsPageProps) {
	return (
		<LegalContentLayout title="Sanctioned countries and regions">
			<p>
				Snapflow is not available in the countries and regions below. Accounts
				cannot be created or used from them, and machines located in them cannot
				be enrolled or listed.
			</p>
			<h2>Countries</h2>
			<PlaceList places={countries} />
			<h2>Regions</h2>
			<PlaceList places={subdivisions} />
		</LegalContentLayout>
	);
}
