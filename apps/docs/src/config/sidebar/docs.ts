/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

import {
	type SidebarItem,
	sidebarGroup,
	sidebarPage,
	sidebarSubsection,
} from './items';

export const DOCS_SIDEBAR: readonly SidebarItem[] = [
	sidebarGroup('Get started', [
		sidebarPage('index', 'Overview'),
		sidebarPage('get-started/quickstart-app', 'Deploy an app'),
		sidebarPage('get-started/quickstart-sandbox', 'Run code in a sandbox'),
		sidebarPage('get-started/glossary', 'Glossary'),
	]),
	sidebarGroup('Concepts', [
		sidebarPage('concepts/how-snapflow-works', 'How Snapflow works'),
		sidebarPage(
			'concepts/projects-environments-services',
			'Projects and services'
		),
		sidebarPage('concepts/machines-and-placement', 'Machines and placement'),
		sidebarPage(
			'concepts/shared-and-dedicated-cpu',
			'Shared and dedicated CPU'
		),
		sidebarPage('concepts/security-and-isolation', 'Security and isolation'),
	]),
	sidebarGroup('Deploy apps', [
		sidebarPage('deploy/projects', 'Projects and environments'),
		sidebarSubsection('Create a service', [
			sidebarPage('deploy/git', 'Git repository'),
			sidebarPage('deploy/docker-image', 'Docker image'),
			sidebarPage('deploy/dockerfile-and-zip', 'Dockerfile or zip file'),
			sidebarPage('deploy/compose', 'Docker Compose'),
			sidebarPage('deploy/databases', 'Databases'),
			sidebarPage('deploy/templates', 'Templates'),
		]),
		sidebarSubsection('Deploy and monitor', [
			sidebarPage('deploy/manage-services', 'Manage a service'),
			sidebarPage('deploy/deployments', 'Deployments and logs'),
			sidebarPage('deploy/metrics-and-terminal', 'Metrics, terminal and files'),
		]),
		sidebarSubsection('Configuration', [
			sidebarPage('deploy/build-settings', 'Build and run'),
			sidebarPage('deploy/variables', 'Variables'),
			sidebarPage('deploy/storage', 'Storage'),
			sidebarPage('deploy/resources', 'Resources'),
			sidebarPage('deploy/health-checks', 'Health checks'),
			sidebarPage('deploy/patches', 'Patches'),
		]),
		sidebarSubsection('Networking', [
			sidebarPage('deploy/domains', 'Domains and HTTPS'),
			sidebarPage('deploy/networking', 'Ports and networking'),
		]),
		sidebarSubsection('Automation', [
			sidebarPage('deploy/automatic-deploys', 'Automatic deploys'),
			sidebarPage('deploy/schedules', 'Scheduled jobs'),
			sidebarPage('deploy/backups', 'Backups'),
		]),
		sidebarPage('deploy/production-checklist', 'Production checklist'),
	]),
	sidebarGroup('Sandboxes', [
		sidebarPage('sandboxes/overview', 'Overview'),
		sidebarSubsection('Create and manage', [
			sidebarPage('sandboxes/create', 'Create a sandbox'),
			sidebarPage('sandboxes/manage', 'Manage a sandbox'),
		]),
		sidebarSubsection('Work in a sandbox', [
			sidebarPage('sandboxes/commands', 'Commands'),
			sidebarPage('sandboxes/files', 'Files'),
			sidebarPage('sandboxes/git', 'Git'),
			sidebarPage('sandboxes/code-interpreter', 'Code interpreter'),
			sidebarPage('sandboxes/computer-use', 'Computer use'),
		]),
		sidebarSubsection('Networking', [
			sidebarPage('sandboxes/previews', 'Previews and ports'),
			sidebarPage('sandboxes/ssh', 'SSH access'),
			sidebarPage('sandboxes/network-rules', 'Network rules'),
		]),
		sidebarSubsection('Images and storage', [
			sidebarPage('sandboxes/snapshots', 'Snapshots'),
			sidebarPage('sandboxes/volumes', 'Volumes'),
			sidebarPage('sandboxes/secrets', 'Secrets'),
			sidebarPage('sandboxes/registries', 'Private registries'),
		]),
		sidebarSubsection('Placement and recovery', [
			sidebarPage('sandboxes/placement-and-prices', 'Placement and prices'),
			sidebarPage('sandboxes/marketplace', 'Marketplace'),
			sidebarPage('sandboxes/recovery', 'Recovery'),
		]),
	]),
	sidebarGroup('Billing', [
		sidebarSubsection('How you pay', [
			sidebarPage('billing/how-billing-works', 'How billing works'),
			sidebarPage('billing/pricing', 'Pricing'),
			sidebarPage('billing/escrow', 'Escrow'),
			sidebarPage('billing/running-out-of-funds', 'Running out of funds'),
			sidebarPage('billing/usage-and-receipts', 'Usage and receipts'),
		]),
		sidebarSubsection('Team wallet', [
			sidebarPage('billing/team-wallet', 'Manage the wallet'),
			sidebarPage('billing/fund-team-wallet', 'Fund the wallet'),
			sidebarPage('billing/automatic-top-up', 'Automatic top-up'),
			sidebarPage('billing/withdrawals', 'Withdrawals'),
			sidebarPage('billing/spending-limits', 'Spending limits'),
		]),
	]),
	sidebarGroup('Organization', [
		sidebarSubsection('Members and access', [
			sidebarPage('organization/settings', 'Organization settings'),
			sidebarPage('organization/members-and-roles', 'Members and roles'),
			sidebarPage('organization/api-keys', 'API keys'),
			sidebarPage('organization/audit-logs', 'Audit logs'),
			sidebarPage('organization/account', 'Your account'),
		]),
		sidebarSubsection('Integrations', [
			sidebarPage('organization/webhooks', 'Webhooks'),
			sidebarPage('organization/notifications', 'Notifications'),
		]),
		sidebarSubsection('Limits and rules', [
			sidebarPage('organization/limits', 'Limits and quotas'),
			sidebarPage('organization/acceptable-use', 'Acceptable use'),
		]),
	]),
	sidebarGroup('Troubleshooting', [
		sidebarPage('troubleshooting/errors', 'Errors'),
		sidebarPage('troubleshooting/deployments', 'Deployments'),
		sidebarPage('troubleshooting/sandboxes', 'Sandboxes'),
		sidebarPage('troubleshooting/payments', 'Payments'),
	]),
];
