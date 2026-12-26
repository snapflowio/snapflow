/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { error } from '@sveltejs/kit';
import { HttpStatus } from '#lib/api/errors/error-catalog.ts';
import {
	isWalletSection,
	WalletSection,
} from '#lib/features/billing/lib/funding/billing-wallet.ts';
import type { PageLoad } from './$types';

const SECTION_NOT_FOUND = 'Wallet page not found';

export const load: PageLoad = ({
	params: { section = WalletSection.Overview },
}) => {
	if (!isWalletSection(section)) error(HttpStatus.NOT_FOUND, SECTION_NOT_FOUND);
	return { section };
};
