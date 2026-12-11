/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { OptionalProps, PrimaryKeyProp } from '@mikro-orm/core';
import {
	Check,
	Entity,
	PrimaryKey,
	Property,
	Unique,
} from '@mikro-orm/decorators/legacy';
import type { TemplateManifest } from '@snapflow/schemas/template/schemas/template-manifest.schema';
import { TEMPLATE_COLUMN_LENGTHS } from '../constants/template.constants';
import { TEMPLATE_DATABASE_CHECK } from '../constants/template-database-check.constants';

@Entity({ tableName: 'template_version' })
@Unique({
	name: 'UQ_template_version_snapshot_name',
	properties: ['snapshotName'],
})
@Check({
	name: 'CHK_template_version_verification',
	expression: TEMPLATE_DATABASE_CHECK.versionVerification,
})
export class TemplateVersion {
	[OptionalProps]?: 'createdAt' | 'verifiedAt' | 'verificationRunId';

	[PrimaryKeyProp]?: ['templateId', 'versionKey'];

	@PrimaryKey({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.templateId})`,
		fieldName: 'templateId',
	})
	templateId: string;

	@PrimaryKey({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.versionKey})`,
		fieldName: 'versionKey',
	})
	versionKey: string;

	@Property({
		type: 'json',
		columnType: 'jsonb',
	})
	manifest: TemplateManifest;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.imageReference})`,
		fieldName: 'imageReference',
	})
	imageReference: string;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.snapshotName})`,
		fieldName: 'snapshotName',
	})
	snapshotName: string;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'verifiedAt',
		nullable: true,
	})
	verifiedAt: Date | null = null;

	@Property({
		type: 'string',
		columnType: `varchar(${TEMPLATE_COLUMN_LENGTHS.verificationRunId})`,
		fieldName: 'verificationRunId',
		nullable: true,
	})
	verificationRunId: string | null = null;

	@Property({
		type: 'datetime',
		columnType: 'timestamptz(3)',
		fieldName: 'createdAt',
		defaultRaw: 'now()',
		onCreate: () => new Date(),
	})
	createdAt: Date;
}
