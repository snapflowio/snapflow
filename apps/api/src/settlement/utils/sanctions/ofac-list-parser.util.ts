/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { SanctionsListParser } from '../../types/sanctions.types';
import { OfacListCollector } from './ofac-list-collector.util';
import { walkXmlElements } from './xml-element-walker.util';

export const parseOfacList: SanctionsListParser = async (chunks) => {
	const collector = new OfacListCollector();
	await walkXmlElements(chunks, (element) => collector.element(element));
	return collector.list();
};
