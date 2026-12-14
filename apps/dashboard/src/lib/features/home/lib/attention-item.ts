/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import type { PageBannerCountdown } from '#lib/components/page-banner/page-banner-state.svelte.ts';
import type { NoticeTone } from '#lib/components/ui/notice-tone.ts';

export const AttentionSeverity = {
	Blocking: 'blocking',
	Action: 'action',
	Setup: 'setup',
} as const;

export type AttentionSeverity =
	(typeof AttentionSeverity)[keyof typeof AttentionSeverity];

export const ATTENTION_SEVERITY_ORDER = [
	AttentionSeverity.Blocking,
	AttentionSeverity.Action,
	AttentionSeverity.Setup,
] as const satisfies readonly AttentionSeverity[];

export const ATTENTION_SEVERITY_LABELS = {
	[AttentionSeverity.Blocking]: 'Blocking',
	[AttentionSeverity.Action]: 'Action needed',
	[AttentionSeverity.Setup]: 'Setup',
} as const satisfies Record<AttentionSeverity, string>;

export const AttentionArea = {
	Billing: 'billing',
	Payouts: 'payouts',
	Machines: 'machines',
	Sandboxes: 'sandboxes',
	Account: 'account',
} as const;

export type AttentionArea = (typeof AttentionArea)[keyof typeof AttentionArea];

export interface AttentionAction {
	label: string;
	href: string;
}

export interface AttentionItem {
	id: string;
	area: AttentionArea;
	severity: AttentionSeverity;
	tone: NoticeTone;
	title: string;
	description?: string;
	action?: AttentionAction;
	global: boolean;
	countdown?: PageBannerCountdown;
	count?: number;
}

export interface AttentionSummary {
	count: number;
	blocking: boolean;
}

export interface SetupProgress {
	done: number;
	total: number;
}

export function attentionWeight(item: AttentionItem): number {
	return item.count ?? 1;
}

export function bySeverity(left: AttentionItem, right: AttentionItem): number {
	return (
		ATTENTION_SEVERITY_ORDER.indexOf(left.severity) -
		ATTENTION_SEVERITY_ORDER.indexOf(right.severity)
	);
}
