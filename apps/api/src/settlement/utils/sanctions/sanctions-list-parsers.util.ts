/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { SanctionsListSource } from '../../enums/sanctions/sanctions-list-source.enum';
import type { SanctionsListParser } from '../../types/sanctions.types';
import { parseEuList } from './eu-list-parser.util';
import { parseOfacList } from './ofac-list-parser.util';
import { parseUkList } from './uk-list-parser.util';
import { parseUnList } from './un-list-parser.util';

export const SANCTIONS_LIST_PARSER: Readonly<
	Record<SanctionsListSource, SanctionsListParser>
> = {
	[SanctionsListSource.OFAC_SDN]: parseOfacList,
	[SanctionsListSource.OFAC_CONSOLIDATED]: parseOfacList,
	[SanctionsListSource.EU]: parseEuList,
	[SanctionsListSource.UK]: parseUkList,
	[SanctionsListSource.UN]: parseUnList,
};
