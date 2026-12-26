/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { contract } from '@snapflow/schemas/common/utils/contract.util';
import { PROJECT_PASSPHRASE_MIN_LENGTH } from '@snapflow/schemas/project/constants/project-transfer.constants';
import { serviceKindSchema } from '@snapflow/schemas/service/enums/service-kind.enum';
import * as z from 'zod';
import { TIMESTAMP_EXAMPLE } from '../../common/dto/fields/timestamp.field';
import { PROJECT_TRANSFER_LIMITS } from '../constants/project-transfer.constants';
import type { ImportedProject } from './project-bundle.dto';

const passphrase = z.string().min(PROJECT_PASSPHRASE_MIN_LENGTH);

const warnings = z.array(z.string()).meta({
	description: 'What needs attention after the import',
});

export const exportProjectSchema = contract(
	'ExportProject',
	z.strictObject({
		serviceIds: z
			.array(z.uuid())
			.max(PROJECT_TRANSFER_LIMITS.SERVICES)
			.optional()
			.meta({
				description:
					'Services to export; leave it out to export every service you can access',
			}),
		passphrase: passphrase.meta({
			description:
				'Encrypts the file. It is not stored; without it the file cannot be imported',
		}),
	})
);

export type ExportProjectDto = z.output<typeof exportProjectSchema>;

export const projectFileSchema = contract(
	'ProjectFile',
	z.object({
		fileName: z.string().meta({ example: 'storefront-2026-12-16.snapflow' }),
		content: z.string().meta({ description: 'Content of the encrypted file' }),
	})
);

export type ProjectFileDto = z.input<typeof projectFileSchema>;

export const importProjectSchema = contract(
	'ImportProject',
	z.strictObject({
		file: z.string().nonempty().meta({
			description: 'Content of a file made by exporting a project',
		}),
		passphrase: z.string().nonempty().meta({
			description: 'Passphrase the file was exported with',
		}),
	})
);

export type ImportProjectDto = z.output<typeof importProjectSchema>;

export const projectImportPreviewSchema = contract(
	'ProjectImportPreview',
	z.object({
		projectName: z.string(),
		exportedAt: z.iso.datetime().meta({ example: TIMESTAMP_EXAMPLE }),
		environments: z.array(
			z.object({
				name: z.string(),
				services: z.array(
					z.object({ name: z.string(), kind: serviceKindSchema })
				),
			})
		),
		warnings,
	})
);

export type ProjectImportPreviewDto = z.input<
	typeof projectImportPreviewSchema
>;

export function toProjectImportPreviewDto({
	project,
	exportedAt,
	environments,
	warnings,
}: ImportedProject): ProjectImportPreviewDto {
	return {
		projectName: project.name,
		exportedAt,
		environments: environments.map(({ name, services }) => ({
			name,
			services: services.map((service) => ({
				name: service.name,
				kind: service.configuration.kind,
			})),
		})),
		warnings,
	};
}

export const importedProjectSchema = contract(
	'ImportedProject',
	z.object({ projectId: z.string(), projectName: z.string(), warnings })
);

export type ImportedProjectDto = z.input<typeof importedProjectSchema>;
