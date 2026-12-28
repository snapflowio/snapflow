/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { FormulaColumns, FormulaTable } from '@mikro-orm/core';
import { environmentMachineSql } from '../../environment/queries/environment-machine.query';
import type { Sandbox } from '../entities/sandbox.entity';

export function sandboxEnvironmentSql(
	_columns: FormulaColumns<Sandbox>,
	table: FormulaTable
): string {
	return `(
		SELECT json_build_object(
			'id', environment.id,
			'name', environment.name,
			'machineId', ${environmentMachineSql('environment')},
			'project', json_build_object('id', project.id, 'name', project.name)
		)
		FROM environment
		JOIN project ON project.id = environment."projectId"
		WHERE environment.id = ${table.alias}."environmentId"
	)`;
}
