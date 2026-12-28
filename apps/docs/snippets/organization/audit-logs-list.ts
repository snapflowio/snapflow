import { AuditOrigin, AuditTarget, Snapflow } from '@snapflow/sdk';

const DAYS_BACK = 7;
const MILLISECONDS_PER_DAY = 86_400_000;

const snapflow = new Snapflow();

const from = new Date(Date.now() - DAYS_BACK * MILLISECONDS_PER_DAY);

for await (const entry of snapflow.auditLogs.list({
	from: from.toISOString(),
	origins: [AuditOrigin.Sdk],
	targetTypes: [AuditTarget.Service, AuditTarget.Deployment],
})) {
	console.log(entry.createdAt, entry.action, entry.targetType, entry.targetId);
	console.log(entry.actorDisplayName ?? entry.actorId, entry.statusCode);
}
