/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { EntityManager } from '@mikro-orm/postgresql';
import type { Service } from '../entities/service.entity';
import type { ServiceSecretField } from '../services/configuration/service-secret-cipher.service';
import type { TextRenaming } from '../utils/naming/app-name-renaming.util';

export interface ServiceDuplication {
	manager: EntityManager;
	source: Service;
	copy: Service;
	rename: TextRenaming;
	reseal(field: ServiceSecretField, envelope: string | null): string | null;
	resealText(field: ServiceSecretField, envelope: string | null): string | null;
}

export type ServiceKindDuplicator = (
	duplication: ServiceDuplication
) => Promise<void>;
