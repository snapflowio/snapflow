/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import { renderComponent } from '@tanstack/svelte-table';
import CellContent from './cell-content.svelte';
import EmptyCell from './empty-cell.svelte';
import NameCell, { type NameCellProps } from './name-cell.svelte';
import type { ResourceCell } from './resource-table.ts';

export function resourceTextCell(cell: ResourceCell) {
	return renderComponent(CellContent, { ...cell });
}

export function resourceNameCell(cell: NameCellProps) {
	return renderComponent(NameCell, { ...cell });
}

export function emptyCell(label?: string) {
	return renderComponent(EmptyCell, { label });
}
