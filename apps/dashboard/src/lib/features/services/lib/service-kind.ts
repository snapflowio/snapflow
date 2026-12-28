/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import CircuitBoard from '@lucide/svelte/icons/circuit-board';
import Database from '@lucide/svelte/icons/database';
import Globe from '@lucide/svelte/icons/globe';
import {
	type DatabaseEngine,
	type Service,
	ServiceKind,
} from '@snapflow/api-client';
import type { IconComponent } from '#lib/components/icons/icon-component.ts';
import type { TileVisual } from '#lib/components/ui/avatar/icon-tile.svelte';
import {
	DATABASE_ENGINE_ICON,
	DATABASE_ENGINE_LABEL,
} from './database-engine.ts';

interface ServiceType {
	kind: ServiceKind;
	databaseEngine?: DatabaseEngine | null;
}

const SERVICE_KIND_LABEL: Readonly<Record<ServiceKind, string>> = {
	[ServiceKind.Application]: 'Application',
	[ServiceKind.Compose]: 'Compose',
	[ServiceKind.Database]: 'Database',
};

export const SERVICE_KIND_ICON: Readonly<Record<ServiceKind, IconComponent>> = {
	[ServiceKind.Application]: Globe,
	[ServiceKind.Compose]: CircuitBoard,
	[ServiceKind.Database]: Database,
};

export const SERVICE_KIND_OPTIONS = Object.values(ServiceKind).map((kind) => ({
	value: kind,
	label: SERVICE_KIND_LABEL[kind],
	icon: SERVICE_KIND_ICON[kind],
}));

export function serviceKindLabel(kind: ServiceKind): string {
	return SERVICE_KIND_LABEL[kind];
}

export function serviceTypeLabel({
	kind,
	databaseEngine,
}: ServiceType): string {
	return databaseEngine
		? DATABASE_ENGINE_LABEL[databaseEngine]
		: SERVICE_KIND_LABEL[kind];
}

export function serviceTile({
	kind,
	databaseEngine,
	icon,
}: ServiceType & Pick<Service, 'icon'>): TileVisual {
	return databaseEngine
		? { icon: DATABASE_ENGINE_ICON[databaseEngine], image: icon, bare: true }
		: { icon: SERVICE_KIND_ICON[kind], image: icon };
}
