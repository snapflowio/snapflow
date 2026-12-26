/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps } from '@mikro-orm/core';
import { Entity, ManyToOne, Property } from '@mikro-orm/decorators/legacy';
import {
	createdAtColumn,
	textColumn,
	timestampColumn,
	updatedAtColumn,
} from '../../infra/database/utils/entity-columns.util';
import { Organization } from '../../organization/entities/organization.entity';

@Entity({ tableName: 'database_certificate_authority' })
export class DatabaseCertificateAuthority {
	[OptionalProps]?: 'createdAt' | 'updatedAt';

	@ManyToOne({
		entity: () => Organization,
		mapToPk: true,
		primary: true,
		joinColumn: 'organizationId',
		columnType: 'uuid',
		deleteRule: 'cascade',
		updateRule: 'no action',
		foreignKeyName: 'FK_database_certificate_authority_organization',
	})
	organizationId: string;

	@Property(textColumn('certificate'))
	certificate: string;

	@Property(textColumn('encryptedPrivateKey'))
	encryptedPrivateKey: string;

	@Property(timestampColumn('expiresAt'))
	expiresAt: Date;

	@Property(createdAtColumn)
	createdAt: Date;

	@Property(updatedAtColumn)
	updatedAt: Date;
}
