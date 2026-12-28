/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import * as z from 'zod';

export enum Continent {
	AFRICA = 'africa',
	ASIA = 'asia',
	EUROPE = 'europe',
	NORTH_AMERICA = 'north-america',
	OCEANIA = 'oceania',
	SOUTH_AMERICA = 'south-america',
}

export const continentSchema = contract('Continent', z.enum(Continent));
