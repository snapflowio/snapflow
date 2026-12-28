/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { UiIconName } from './ui-icon-paths';
import type { UiBadgeTone } from './ui-styles';

export const ORGANIZATION_NAME = 'Acme';
export const PROJECT_NAME = 'Acme Storefront';
export const ENVIRONMENT_NAME = 'production';
export const PROJECTS_LABEL = 'Projects';

type SidebarItem = { label: string; icon: UiIconName };

export const ENVIRONMENT_NAV = [
	{ label: 'Overview', icon: 'layoutGrid' },
	{ label: 'New service', icon: 'plus' },
	{ label: 'Templates', icon: 'layoutTemplate' },
] as const satisfies readonly SidebarItem[];

export const ACTIVE_ENVIRONMENT_ITEM = 'Overview';

const ServiceKind = {
	Application: 'application',
	Compose: 'compose',
	Database: 'database',
} as const;

type ServiceKind = (typeof ServiceKind)[keyof typeof ServiceKind];

export const SERVICE_ICON = {
	[ServiceKind.Application]: 'globe',
	[ServiceKind.Compose]: 'layers',
	[ServiceKind.Database]: 'database',
} as const satisfies Record<ServiceKind, UiIconName>;

const ServiceStatus = {
	Running: 'Running',
	Deploying: 'Deploying',
} as const;

type ServiceStatus = (typeof ServiceStatus)[keyof typeof ServiceStatus];

export const STATUS_TONE = {
	[ServiceStatus.Running]: 'success',
	[ServiceStatus.Deploying]: 'neutral',
} as const satisfies Record<ServiceStatus, UiBadgeTone>;

export const TOTAL_PRICE = '$0.49/h in USDC';

type Machine = { name: string; location: string; price: string };

const AMSTERDAM_XEON: Machine = {
	name: 'Xeon E-2388G',
	location: 'Amsterdam, NL',
	price: '$0.026/h',
};
const FRANKFURT_EPYC: Machine = {
	name: 'EPYC 9554',
	location: 'Frankfurt, DE',
	price: '$0.048/h',
};
const ASHBURN_RYZEN: Machine = {
	name: 'Ryzen 9 7950X',
	location: 'Ashburn, US',
	price: '$0.021/h',
};
const SINGAPORE_XEON: Machine = {
	name: 'Xeon Gold 6338',
	location: 'Singapore, SG',
	price: '$0.032/h',
};
const HELSINKI_THREADRIPPER: Machine = {
	name: 'Threadripper 7980X',
	location: 'Helsinki, FI',
	price: '$0.290/h',
};

export const SERVICES = [
	{
		name: 'storefront-web',
		kind: ServiceKind.Application,
		status: ServiceStatus.Deploying,
		machine: FRANKFURT_EPYC,
	},
	{
		name: 'checkout-api',
		kind: ServiceKind.Application,
		status: ServiceStatus.Running,
		machine: FRANKFURT_EPYC,
	},
	{
		name: 'orders-db',
		kind: ServiceKind.Database,
		status: ServiceStatus.Running,
		machine: AMSTERDAM_XEON,
	},
	{
		name: 'cache',
		kind: ServiceKind.Database,
		status: ServiceStatus.Running,
		machine: AMSTERDAM_XEON,
	},
	{
		name: 'status-page',
		kind: ServiceKind.Compose,
		status: ServiceStatus.Running,
		machine: ASHBURN_RYZEN,
	},
	{
		name: 'analytics',
		kind: ServiceKind.Compose,
		status: ServiceStatus.Running,
		machine: SINGAPORE_XEON,
	},
	{
		name: 'video-worker',
		kind: ServiceKind.Application,
		status: ServiceStatus.Running,
		machine: HELSINKI_THREADRIPPER,
	},
] as const satisfies readonly {
	name: string;
	kind: ServiceKind;
	status: ServiceStatus;
	machine: Machine;
}[];

export const [ACTIVE_SERVICE] = SERVICES;

export const SERVICE_COLUMNS = [
	'Service',
	'Status',
	'Machine',
	'Location',
	'Price',
] as const;
