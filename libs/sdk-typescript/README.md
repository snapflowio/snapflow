# Snapflow TypeScript SDK

The official TypeScript SDK for Snapflow: deploy apps, Compose stacks,
databases and templates, run sandboxes, and work with the compute marketplace
and USDC billing through the Snapflow API and Edge network.

```bash
npm install @snapflow/sdk
```

The SDK needs Node.js 22 or newer.

## Configuration

```ts
import { Snapflow } from '@snapflow/sdk';

const snapflow = new Snapflow({
  apiKey: process.env.SNAPFLOW_API_KEY,
  apiUrl: process.env.SNAPFLOW_API_URL,
  timeout: 60,
  maxRetries: 2,
});
```

Every option is optional. Outside the browser, `apiKey` and `apiUrl` fall back
to `SNAPFLOW_API_KEY` and `SNAPFLOW_API_URL`; `apiUrl` defaults to
`https://snapflow.io/api`. An API key is always required and belongs to one
organization. Durations are seconds everywhere in the SDK.

`timeout` bounds each request, and `maxRetries` sets how often a failed request
is retried: connection errors and 408, 425, 429, 502, 503 and 504 responses are
retried with exponential backoff and jitter, honouring `Retry-After`. Only
`GET`, `HEAD`, `PUT` and `DELETE` requests and requests with an idempotency key
are retried; other errors, HTTP 500 included, are not. Pass `fetch` to use your
own fetch implementation.

## Projects, environments and services

The client follows the dashboard: a project holds environments, an
environment holds services, and a service holds its deployments, logs,
metrics, variables, domains, ports, storage, backups and schedules.
`snapflow.project(nameOrId)` and `snapflow.service(id)` return handles without
a request; the first method you call sends one. Projects, environments and
services are addressable by name or ID:

```ts
const production = snapflow.project('shop').environment('production');

for await (const service of production.services.list()) {
  console.log(service.name, service.status);
}

const app = production.service('web');
const deployment = await app.deploy();
await deployment.wait({ timeout: 600 });

for await (const line of app.logs()) {
  console.log(line.text);
}
```

There is one way to reach everything. A plural property is a collection: it
lists, creates and runs collection-wide queries. A singular method returns a
handle to one resource, and every action on that resource lives on the handle;
`get()` reads it. Handles nest the same way, so a port of a service is
`service.port(portId)` and a delivery of a webhook is
`snapflow.webhook(id).delivery(deliveryId)`.

Required values are positional and identity comes from the handle; a trailing
object carries only optional settings, and every method ends with optional
`RequestOptions` (`signal`, `timeout`, `idempotencyKey`):

```ts
import { DatabaseEngine } from '@snapflow/sdk';

const project = await snapflow.projects.create('shop');
const staging = await project.environments.create('staging');
const api = await staging.services.createApplication('api');
const db = await staging.services.createDatabase('db', DatabaseEngine.Postgres);

await api.variables.set('DATABASE_URL', databaseUrl);
await api.domains.create('api.example.com');
await api.redeploy({}, { timeout: 30 });

const port = await api.ports.create({ targetPort: 8080 });
await api.port(port.id).delete();
```

| Handle | Collections | Handles |
| --- | --- | --- |
| `Project` | `environments`, `variables` | `environment(nameOrId)` |
| `Environment` | `services`, `variables` | `service(nameOrId)` |
| `Service` | `deployments`, `domains`, `ports`, `storage`, `backups`, `volumeBackups`, `schedules`, `containers`, `redirects`, `basicAuthUsers`, `patches`, `previews`, `rollbacks`, `variables` | `domain`, `port`, `backup`, `volumeBackup`, `schedule`, `container`, `redirect`, `basicAuthUser`, `patch`, `preview`, `rollback`, `storage.mount` |
| `Service` by kind | `application`, `compose`, `database` (`database.imports`) | `database.import` |
| `Sandbox` | `process.sessions`, `ptys`, `exposures`, `domains`, `sshGrants` | `process.session`, `pty`, `exposure`, `preview(port)`, `sshGrant` |

Top-level collections list across projects and cover the rest of the API;
each has a singular handle method on the client:

| Collection | Handle | What it covers |
| --- | --- | --- |
| `projects`, `services`, `deployments` | `project`, `service`, `deployment` | Projects and their services |
| `domains`, `backups`, `volumeArchives` | through `service(id)` | Cross-project lists |
| `templates`, `destinations`, `gitProviders`, `sshKeys`, `sshKnownHosts`, `tags` | `template`, `destination`, `gitProvider`, `sshKey`, `sshKnownHost`, `tag` | Shared settings |
| `sandboxes`, `snapshots`, `volumes`, `secrets`, `registries` | `sandbox`, `snapshot`, `volume`, `secret`, `registry` | Sandboxes and their storage |
| `webhooks`, `notificationChannels` | `webhook`, `notificationChannel` | Outbound events |
| `machines`, `listings`, `host.enrollmentKeys` | `machine`, `listing`, `host.machine`, `host.enrollmentKey` | The compute marketplace |
| `auditLogs`, `users`, `organization.members`, `organization.invitations`, `organization.roles` | `apiKey`, `organization.member`, `organization.invitation` | Account |

`organization`, `billing`, `host` and `settlement` are namespaces for the
organization itself. They follow the same rules: lists are collections
(`billing.receipts`, `billing.statements`, `host.machines`, `host.enrollmentKeys`,
`settlement.channels`, `organization.members`, `organization.quotaIncreaseRequests`), what they hold by ID is a handle
(`billing.receipt(id)`, `settlement.autoTopUp(payer)`), the profiles are
`billing.profile` and `host.profile` with `get` and `update`, and computed
reports such as `billing.overview()` or `host.demand()` are plain methods.

Variables are a key-value map with the verbs of a `Map`: `list`, `get`, `set`
and `delete`.

Request and response types are generated from the API and exported under their
API names, for example `CreateCompose` and `DeploymentStatus`. Where a handle
takes the name, the record is exported with an `Info` suffix: `ProjectInfo`,
`EnvironmentInfo`, `ServiceInfo`, `DeploymentInfo`, `SandboxInfo`,
`SnapshotInfo`, `VolumeInfo`, `SecretInfo` and so on.

## Pagination

List methods return a `PagePromise`. Await it for the first page, or iterate
it with `for await` to walk every item across pages:

```ts
import { ServiceRuntimeState } from '@snapflow/sdk';

const page = await snapflow.services.list({
  runtimeStates: [ServiceRuntimeState.Unhealthy],
});
console.log(page.items, page.hasNextPage());

for await (const deployment of app.deployments.list()) {
  console.log(deployment.id, deployment.status);
}
```

## Deploy and follow a service

```ts
import { DeploymentStatus } from '@snapflow/sdk';

const ghost = await production.services.createCompose('ghost');
await ghost.compose.saveFile({ composeFile });
const deployment = await ghost.deploy();

for await (const line of deployment.logs()) {
  console.log(`[${line.stream}] ${line.text}`);
}

const finished = await deployment.wait({ timeout: 600 });
console.log(finished.status === DeploymentStatus.Done);
```

Logs are awaitable and iterable: `await deployment.logs()` reads what is
there now, and `for await` follows new lines until the deployment finishes.
`service.logs()` follows the runtime logs of a running service until you
break or abort. `deployment.wait` resolves with the finished deployment and
rejects with `SnapflowDeploymentError` when it failed or was cancelled, or
with `SnapflowWaitTimeoutError` when the timeout passes first.

Templates deploy a whole stack in one call:

```ts
const templates = await snapflow.templates.list();
const blog = await production.services.createFromTemplate('ghost');
```

## Sandboxes

`sandboxes.create` waits until the sandbox runs and returns its handle. A
`Sandbox` is `AsyncDisposable`, so `await using` deletes it when the block
ends:

```ts
import { WorkloadMode } from '@snapflow/sdk';

await using sandbox = await snapflow.sandboxes.create(
  {
    mode: WorkloadMode.Ephemeral,
    image: 'ubuntu:24.04',
    resources: { cpu: 2, memory: 4, disk: 20 },
  },
  { timeout: 120, onBuildLogs: (line) => console.log(line) },
);

const { exitCode, stdout } = await sandbox.process.exec('uname -a');

await sandbox.fs.uploadFile(Buffer.from('hello'), '/workspace/hello.txt');
const contents = await sandbox.fs.downloadFile('/workspace/hello.txt');
```

`exec` waits for the command and buffers its output. To stream output or
run long work, `spawn` returns a `CommandHandle`: `logs()` reads or follows
its output, `sendInput` writes to it and `wait` returns the result; disposing
it ends its session:

```ts
await using tests = await sandbox.process.spawn('npm test', {
  cwd: '/workspace',
});
for await (const { stream, data } of tests.logs()) {
  (stream === 'stderr' ? process.stderr : process.stdout).write(data);
}
const { exitCode } = await tests.wait();

await using server = await sandbox.process.spawn('npm run dev', {
  cwd: '/workspace',
});
for await (const { data } of server.logs()) {
  if (data.includes('ready')) break;
}
const preview = await sandbox.preview(3000).share();
```

Named sessions keep their shell state between commands:

```ts
const shell = await sandbox.process.sessions.create();
await shell.run('cd /workspace && export NODE_ENV=test');
const build = await shell.run('npm run build');
console.log(await build.logs());
```

`snapflow.sandbox(nameOrId)` returns the handle of an existing sandbox
without a request. It also carries `git`, `ptys`, `computerUse`,
`codeInterpreter`, `ports`, `exposures`, `domains`, `sshGrants` and
`secretBindings`, and lifecycle methods such as `start`, `stop`, `pause`,
`archive`, `fork`, `snapshot`, `resize` and `recover`, which resolve with the
sandbox's state once they finish. `await sandbox.get()` reads it:

```ts
const sandbox = snapflow.sandbox('my-sandbox');
const { state } = await sandbox.get();
const access = await sandbox.sshGrants.create({ expiresInMinutes: 60 });
console.log(state, access.sshCommand);
await sandbox.sshGrant(access.id).revoke();

for await (const item of snapflow.sandboxes.list({ labels: { team: 'ml' } })) {
  console.log(item.id, item.state);
}
```

## Placement and prices

Sandboxes run on marketplace machines. All prices are strings of integer
micro-USD: one US dollar is `1000000` micro-USD, so `'250000'` is $0.25. Prices
are all-in and include the platform fee: 40% on top of the host's rate, or 25%
for anything with a GPU.

A placement is either flexible or pinned:

- **Flexible** (the default) lets Snapflow pick the best machine that matches
  `category`, `minimumTier` and `maxHourlyPriceMicroUsd`. Machines nearest to
  the caller are preferred. Set `locations` to restrict placement to
  continents (`Continent.Europe`) or ISO 3166-1 alpha-2 countries (`'DE'`),
  most preferred first.
- **Pinned** runs the sandbox on one `machineId`. Pass the `priceCardId` from a
  quote as `expectedPriceCardId` to fail instead of accepting a changed price.

```ts
import { Continent, MachineCategory, MachineTier, WorkloadMode } from '@snapflow/sdk';

const resources = { cpu: 2, memory: 4, disk: 20 };
const placement = {
  category: MachineCategory.General,
  locations: ['DE', Continent.Europe],
  minimumTier: MachineTier.Verified,
  maxHourlyPriceMicroUsd: '250000',
};

const quote = await snapflow.sandboxes.quote({ placement, resources });
console.log(quote.hourlyPriceMicroUsd, quote.monthlyPriceMicroUsd);

const sandbox = await snapflow.sandboxes.create({
  mode: WorkloadMode.Standard,
  image: 'ubuntu:24.04',
  placement,
  resources,
});
```

A quote is an estimate and does not reserve a machine. Usage is metered per
second with a 10-second minimum per start. A running sandbox whose machine price rises
above `maxHourlyPriceMicroUsd` stops and keeps its disk.

`start` chooses what a pinned sandbox does when its machine is unavailable:
`fail` (the default), `wait`, or `move` onto a matching machine at no more than
`maxHourlyPriceMicroUsd`.

```ts
import { WhenMachineUnavailable } from '@snapflow/sdk';

await sandbox.start({
  whenMachineUnavailable: WhenMachineUnavailable.Move,
  maxHourlyPriceMicroUsd: '300000',
  timeout: 120,
});
const { hourlyPriceMicroUsd, priceIncreaseAt } = await sandbox.pricing();
```

## Computer use and the desktop link

Create the sandbox with the desktop capability, start the desktop, then drive
it through `sandbox.computerUse` or open it in a browser with a single-use
desktop link.

```ts
import { GuestCapability, WorkloadMode } from '@snapflow/sdk';

const sandbox = await snapflow.sandboxes.create({
  mode: WorkloadMode.Ephemeral,
  capabilities: [GuestCapability.Desktop],
});

await sandbox.computerUse.start();
const shot = await sandbox.computerUse.screenshot.takeFullScreen();
const link = await sandbox.computerUse.getDesktopLink({
  sessionLifetimeSeconds: 15 * 60,
});
console.log(`Open the desktop: ${link.url}`);
```

## Webhooks

Snapflow signs webhook deliveries with the Standard Webhooks scheme.
`verifyWebhook` checks the signature and timestamp with WebCrypto and returns
the typed event; pass the raw request body:

```ts
import { verifyWebhook, WebhookEventType } from '@snapflow/sdk';

const event = await verifyWebhook(rawBody, request.headers, process.env.WEBHOOK_SECRET);
if (event.type === WebhookEventType.DeploymentFailed) {
  console.log(event.data);
}
```

It rejects with `SnapflowWebhookVerificationError` for a bad signature or a
timestamp outside the tolerance (300 seconds by default).

## Paying with USDC escrow

Sandboxes are paid from the organization's team wallet through the
SnapflowEscrow contract. `snapflow.settlement.escrow(...)` binds the wallet to
the escrow, USDC token and chain Snapflow reports, so no address is hardcoded.
Amounts are USDC base units (6 decimals, micro-USD). Every write waits for its
receipt and rejects with `SnapflowEscrowError`, which names the contract's
custom error in `contractError` when the call reverts.

```ts
import { createPublicClient, createWalletClient, custom, http } from 'viem';
import { base } from 'viem/chains';

const walletClient = createWalletClient({
  account,
  chain: base,
  transport: custom(window.ethereum),
});
const publicClient = createPublicClient({ chain: base, transport: http() });
const escrow = await snapflow.settlement.escrow({ walletClient, publicClient });

await escrow.deposit(50_000_000n); // approves USDC first when needed
await escrow.deposit(10_000_000n, { permit: true }); // EIP-2612 permit instead
const { free, pending, unlockAt } = await escrow.readAccount();

await escrow.requestWithdrawal(5_000_000n); // stops counting as spendable now
await escrow.cancelWithdrawal(); // or wait out escrow.readWithdrawalDelay()
await escrow.completeWithdrawal(); // pays out once unlockAt has passed
```

Deposits land in the wallet's free balance. Snapflow is paid from it through
one payment channel per team: it issues a cumulative voucher every few minutes
and collects it. A requested withdrawal stops counting as spendable at once and
pays out after the escrow's withdrawal delay, collectable by Snapflow until
then. `snapflow.settlement.escrowAccount()` reports the balances and runway,
and `snapflow.settlement.channel()` what the channel charged and collected.
`escrow.readSuspension()` and `escrow.readDepositAllowed()` read whether the
team wallet is suspended or may deposit.

A payer can also fund the escrow without gas (ERC-3009): it signs for the
relayer it names, and only that relayer can submit it, keeping the optional
relay fee for the gas.

```ts
const signed = await payerEscrow.signDepositAuthorization(
  20_000_000n,
  escrow.account,
  { customer: teamWallet, relayFee: 10_000n }
);
await escrow.depositWithAuthorization(signed);
```

Auto top-up lets Snapflow's relayer pull at most `amount` from the wallet's
USDC allowance into the team's balance, at most `timesPerDay` times a day
(1 to 24) and for a capped relay fee. These terms live only on the deposit
router: `enableAutoTopUp` approves the allowance and sets them in one wallet
request when the wallet supports EIP-5792 batching (amounts in USDC base units,
which equal micro-USD), and changing them is the same call. Any Snapflow
relayer may run a top-up within them, so a relayer change needs nothing from
the wallet. The balance below which a top-up runs, and pausing top-ups, are
set on the Funding page of the dashboard:

```ts
await escrow.enableAutoTopUp({
  customer: teamWallet,
  limits: {
    amount: 50_000_000n,
    maxRelayFee: 50_000n,
    timesPerDay: 4,
  },
  allowance: 500_000_000n,
});
await escrow.disableAutoTopUp(teamWallet);
```

The organization's delegated signer signs the vouchers that pay for usage. One
call authorizes the signer with its consent proof and the scope Snapflow
suggests (hourly cap, total spend cap and expiry), with an optional deposit, as a single wallet
request when the wallet supports EIP-5792 batching. A signer's spending limit
is a bucket that starts empty, refills at its hourly cap and holds at most
24 hours of it; each claim pays at most what the bucket holds.
`escrow.readSignerRemaining(address)` reports what it may authorize now.

```ts
await snapflow.settlement.setUpDelegatedPayments(escrow, {
  deposit: 50_000_000n,
});
```

`escrow.raiseSignerLimit(address, { hourlyCap, spendCap, expiry })` raises the hourly
cap or extends the expiry at once; `escrow.lowerSignerLimit(address,
hourlyCap)` lowers the cap only after the signer thaw period, so vouchers
Snapflow already holds stay collectable.

To stop a signer, `escrow.thawSigner(address)` starts its thaw: the key stays
valid until the thaw ends, so Snapflow can still collect what it signed, and
`escrow.revokeSigner(address)` then removes it for good. A key binds to one
wallet forever, so once the delegated signer is revoked, expired or past its
thaw, `authorizeDelegatedSigner` authorizes a new key Snapflow creates for it.

Hosts read their earnings with `snapflow.settlement.hostEarnings()` and list
them with `hostPostings()`, `hostReductions()`, `hostOffsets()` and
`hostWithdrawals()`, which return page lists like every other list. Each
posting is locked for 48 hours, then Snapflow sends available earnings to the
machine's payout address once a day. The payouts contract keeps earnings per
host key, the address `snapflow status` shows on the machine. Any wallet can
pay a host key's available earnings out sooner, and the contract pays only the
registered payout address:

```ts
import { SupplierPayouts } from '@snapflow/sdk';

const payouts = new SupplierPayouts({
  payoutsAddress,
  walletClient,
  publicClient,
});
const { available } = await payouts.earningsOf(hostKey);
if (available > 0n) await payouts.withdraw(hostKey);
```

## Cancellation and idempotency

API methods accept `RequestOptions` with an `AbortSignal` and a per-request
`timeout`, and waits accept the same pair. Aborting a
local wait does not cancel an operation the API already accepted: keep the ID
and look the resource up before you retry or delete it.

The SDK sends a random `Idempotency-Key` on every mutation the API
deduplicates, such as creating sandboxes, snapshots, forks, volumes, secrets
and SSH access. To retry after losing a response, pass the same key again; a
new key is a new operation.

```ts
const idempotencyKey = crypto.randomUUID();
const volume = await snapflow.volumes.create(
  { name: 'workspace', sizeGiB: 20 },
  { idempotencyKey },
);
```

## Errors

Every API failure rejects with a `SnapflowError` subclass carrying `status`,
`code`, `headers` and a `nextStep` hint. Aborting with your own signal rejects
with the signal's reason, as `fetch` does.

| Class | When |
| --- | --- |
| `SnapflowValidationError` | 400 or 422 |
| `SnapflowAuthenticationError` | 401 |
| `SnapflowPaymentRequiredError` | 402: add funds or raise a budget |
| `SnapflowPermissionError` | 403 |
| `SnapflowNotFoundError` | 404 |
| `SnapflowConflictError` | 409, including the placement errors below |
| `SnapflowRateLimitError` | 429 |
| `SnapflowServerError` | 5xx |
| `SnapflowTimeoutError`, `SnapflowWaitTimeoutError` | A request or a wait ran out of time |
| `SnapflowConnectionError` | The API could not be reached |
| `SnapflowConfigurationError` | Missing API key or invalid API URL |
| `SnapflowDeploymentError` | `deployment.wait` saw a failed deployment |
| `SnapflowWebhookVerificationError` | `verifyWebhook` rejected a delivery |

```ts
import {
  SnapflowMachineUnavailableError,
  SnapflowNotFoundError,
  WorkloadMode,
} from '@snapflow/sdk';

try {
  await snapflow.sandboxes.create({
    mode: WorkloadMode.Standard,
    placement: { machineId, maxHourlyPriceMicroUsd: '250000' },
  });
} catch (error) {
  if (error instanceof SnapflowMachineUnavailableError) {
    console.log(error.reason, error.alternatives);
  } else if (error instanceof SnapflowNotFoundError) {
    console.log(error.nextStep);
  } else {
    throw error;
  }
}
```

Placement conflicts have their own classes: `SnapflowMachineUnavailableError`
carries the `reason` and up to five `alternatives`, `SnapflowPriceChangedError`
the new `quote`, and `SnapflowPriceAboveMaximumError` the
`hourlyPriceMicroUsd` and the sandbox's `maxHourlyPriceMicroUsd`.
