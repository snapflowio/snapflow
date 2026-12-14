// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"
	"encoding/json"
	"log/slog"
	"sync/atomic"
	"time"

	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

const drainTimeout = time.Minute

type ManagerDependencies struct {
	Client        *control.Client
	DesiredState  *control.Section[json.RawMessage]
	Converger     *Converger
	Runtime       Runtime
	Records       RecordStore
	LocalRuntimes *LocalRuntimes
	Snapshots     Snapshots
	Meter         UsageMeter
	PaymentHolds  *PaymentHolds
}

type Manager struct {
	log       *slog.Logger
	client    *control.Client
	runtime   Runtime
	converger *Converger
	snapshots Snapshots
	meter     UsageMeter
	records   *records
	activity  *activity
	local     *LocalRuntimes
	holds     *PaymentHolds
	reporter  *statusReporter
	current   atomic.Pointer[apiclient.MachineSandboxDesiredState]
	desired   *control.Section[json.RawMessage]
	workers   *workerPool
	releases  *releases
}

func NewManager(deps ManagerDependencies) (*Manager, error) {
	statusLimit, err := apivalidation.MaximumItems(statusReportSchema, statusReportStatusProperty)
	if err != nil {
		return nil, err
	}
	termination, err := loadTerminationLimits()
	if err != nil {
		return nil, err
	}
	logger := slog.Default().With(slog.String("component", "sandbox_convergence"))
	service := &Manager{
		log: logger, client: deps.Client, desired: deps.DesiredState, runtime: deps.Runtime, converger: deps.Converger, snapshots: deps.Snapshots, meter: deps.Meter,
		records: newRecords(deps.Records), activity: newActivity(), local: deps.LocalRuntimes, holds: deps.PaymentHolds,
		releases: newReleases(deps.Runtime.MarkReleasing),
	}
	service.reporter = &statusReporter{
		log: logger, client: deps.Client, runtime: deps.Runtime, records: service.records,
		activity: service.activity, local: deps.LocalRuntimes, document: service.currentDocument,
		trigger: make(chan struct{}, 1), limit: statusLimit, termination: termination,
	}
	return service, nil
}

func (manager *Manager) Run(ctx context.Context) error {
	if err := manager.records.load(ctx); err != nil {
		return err
	}
	lifecycleContext, stopLifecycle := context.WithCancel(ctx)
	defer stopLifecycle()
	operationContext, cancelOperations := drainingContext(lifecycleContext, drainTimeout)
	defer cancelOperations()
	manager.workers = newWorkerPool(operationContext, manager.synchronize)

	reporterContext, stopReporter := context.WithCancel(context.WithoutCancel(ctx))
	reporterDone := make(chan struct{})
	go func() {
		defer close(reporterDone)
		manager.reporter.run(reporterContext)
	}()

	holdsDone := make(chan struct{})
	go func() {
		defer close(holdsDone)
		manager.followHolds(lifecycleContext)
	}()

	manager.watch(lifecycleContext)
	stopLifecycle()
	<-holdsDone
	manager.workers.stop()
	manager.releases.endAll()
	stopReporter()
	<-reporterDone
	manager.reporter.reportLogged(context.WithoutCancel(ctx))
	manager.log.InfoContext(ctx, "Sandbox convergence stopped")
	return nil
}

func (manager *Manager) followHolds(ctx context.Context) {
	for {
		select {
		case <-ctx.Done():
			return
		case <-manager.holds.changed:
			manager.dispatch(ctx)
		}
	}
}

func drainingContext(ctx context.Context, timeout time.Duration) (context.Context, context.CancelFunc) {
	draining, cancel := context.WithCancel(context.WithoutCancel(ctx))
	stop := context.AfterFunc(ctx, func() {
		time.AfterFunc(timeout, cancel)
	})
	return draining, func() {
		stop()
		cancel()
	}
}

func (manager *Manager) currentDocument() *apiclient.MachineSandboxDesiredState {
	return manager.current.Load()
}
