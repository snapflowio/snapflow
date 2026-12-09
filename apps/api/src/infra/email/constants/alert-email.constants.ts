/*
 * Copyright (c) 2026 Snapflow. All rights reserved.
 *
 * Snapflow is licensed under the GNU Affero General Public License v3.0.
 * You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
 *
 * SPDX-License-Identifier: AGPL-3.0
 */

export const ALERT_EMAIL_TEMPLATE_PATH = './deploy/monitoring/alert-email.tmpl';

export const ALERT_EMAIL_WEBSITE_SCHEME = 'https://';

export const ALERT_EMAIL_FOOTER =
	'You received this email because this address receives the alerts of the Snapflow production cluster.';

export const ALERT_CONTEXT_LABELS = [
	{ name: 'namespace', label: 'Namespace' },
	{ name: 'kind', label: 'Kind' },
	{ name: 'instance', label: 'Instance' },
] as const;

const ALERT_TEMPLATE_NAME = {
	title: 'snapflow.alert.title',
	qualifier: 'snapflow.alert.qualifier',
	note: 'snapflow.alert.note',
	details: 'snapflow.alert.details',
	subject: 'snapflow.alert.subject',
	html: 'snapflow.alert.html',
	text: 'snapflow.alert.text',
} as const;

const ALERT_TIME_LAYOUT = 'Jan 2, 2006 15:04 UTC';

const ALERT_STATUS = { firing: '`firing`', resolved: '`resolved`' } as const;

const include = (name: string) => `{{ template \`${name}\` . }}`;

const alertTime = (field: 'StartsAt' | 'EndsAt') =>
	`{{ .${field}.UTC.Format \`${ALERT_TIME_LAYOUT}\` }}`;

const byCount = (alerts: string, many: string, one = '') =>
	`{{ if gt (len ${alerts}) 1 }}${many}${one && `{{ else }}${one}`}{{ end }}`;

const byStatus = (firing: string, resolved = '') =>
	`{{ if eq .Status ${ALERT_STATUS.firing} }}${firing}${resolved && `{{ else }}${resolved}`}{{ end }}`;

export const ALERT_ACTION = {
	title: include(ALERT_TEMPLATE_NAME.title),
	qualifier: include(ALERT_TEMPLATE_NAME.qualifier),
	note: include(ALERT_TEMPLATE_NAME.note),
	ifFiring: '{{ if .Alerts.Firing }}',
	rangeFiring: '{{ range .Alerts.Firing }}',
	firingCount: '{{ len .Alerts.Firing }}',
	ifResolved: '{{ if .Alerts.Resolved }}',
	rangeResolved: '{{ range .Alerts.Resolved }}',
	resolvedCount: '{{ len .Alerts.Resolved }}',
	end: '{{ end }}',
	value: '{{ . }}',
	summary:
		'{{ with .Annotations.summary }}{{ . }}{{ else }}{{ .Labels.alertname }}{{ end }}',
	withDescription: '{{ with .Annotations.description }}',
	withLabel: (name: string) => `{{ with .Labels.${name} }}`,
	severity: '{{ title .Labels.severity }}',
	startedAt: alertTime('StartsAt'),
	endedAt: alertTime('EndsAt'),
	copyrightYear: '{{ (index .Alerts 0).StartsAt.Year }}',
	ifSeveral: '{{ if gt (len $.Alerts) 1 }}',
} as const;

const ALERT_DEFINITIONS = {
	[ALERT_TEMPLATE_NAME.title]: `{{ if eq (len .Alerts.Firing) 1 }}{{ with index .Alerts.Firing 0 }}${ALERT_ACTION.summary}{{ end }}{{ else }}{{ with .CommonAnnotations.summary }}{{ . }}{{ else }}{{ .CommonLabels.alertname }}{{ end }}{{ end }}`,
	[ALERT_TEMPLATE_NAME.qualifier]: byStatus(
		byCount(
			'.Alerts.Firing',
			`${ALERT_ACTION.firingCount} alerts are firing.`,
			'This alert is firing.'
		),
		byCount(
			'.Alerts.Resolved',
			`All ${ALERT_ACTION.resolvedCount} alerts have resolved.`,
			'This alert has resolved.'
		)
	),
	[ALERT_TEMPLATE_NAME.note]: `${byStatus(
		`You will get another email once ${byCount('.Alerts.Firing', 'they resolve', 'it resolves')}. `
	)}Grafana has the metrics and the Loki logs behind every alert.`,
	[ALERT_TEMPLATE_NAME.subject]: `[{{ .Status | toUpper }}${byStatus(
		byCount('.Alerts.Firing', `:${ALERT_ACTION.firingCount}`),
		byCount('.Alerts.Resolved', `:${ALERT_ACTION.resolvedCount}`)
	)}] ${ALERT_ACTION.title}`,
	[ALERT_TEMPLATE_NAME.details]: [
		`- ${ALERT_ACTION.summary}`,
		'{{- with .Annotations.description }}',
		`  ${ALERT_ACTION.value}${ALERT_ACTION.end}`,
		`  Severity: ${ALERT_ACTION.severity}`,
		`  Started: ${ALERT_ACTION.startedAt}`,
		`{{- if eq .Status ${ALERT_STATUS.resolved} }}`,
		`  Resolved: ${ALERT_ACTION.endedAt}${ALERT_ACTION.end}`,
		...ALERT_CONTEXT_LABELS.flatMap(({ name, label }) => [
			`{{- with .Labels.${name} }}`,
			`  ${label}: ${ALERT_ACTION.value}${ALERT_ACTION.end}`,
		]),
	].join('\n'),
	[ALERT_TEMPLATE_NAME.text]: [
		ALERT_ACTION.title,
		ALERT_ACTION.qualifier,
		'{{- if .Alerts.Firing }}',
		'',
		'Firing',
		'{{- range .Alerts.Firing }}',
		'',
		include(ALERT_TEMPLATE_NAME.details),
		`{{- end }}${ALERT_ACTION.end}`,
		'{{- if .Alerts.Resolved }}',
		'',
		'Resolved',
		'{{- range .Alerts.Resolved }}',
		'',
		include(ALERT_TEMPLATE_NAME.details),
		`{{- end }}${ALERT_ACTION.end}`,
		'',
		ALERT_ACTION.note,
		'',
		ALERT_EMAIL_FOOTER,
	].join('\n'),
};

export function alertmanagerTemplateFile(html: string): string {
	return Object.entries({
		...ALERT_DEFINITIONS,
		[ALERT_TEMPLATE_NAME.html]: html,
	})
		.map(([name, body]) => `{{ define "${name}" }}${body}{{ end }}\n`)
		.join('');
}
