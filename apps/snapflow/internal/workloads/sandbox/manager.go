// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package sandbox

import (
	"context"
	"log/slog"
	"sync/atomic"
	"time"

	"github.com/snapflowio/snapflow/internal/network/control"
	sandboxruntime "github.com/snapflowio/snapflow/internal/workloads/runtime"
	apiclient "github.com/snapflowio/snapflow/libs/api-client-go"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
)

const drainTimeout = time.Minute

type ManagerDependencies struct {
	Client        *control.Client
	DesiredState  *control.Section[apiclient.MachineSandboxDesiredStateDto]
	Converger     *Converger
	Runtime       sandboxruntime.Sandboxes
	Records       RecordStore
	LocalRuntimes *LocalRuntimes
	Snapshots     Snapshots
	Meter         UsageMeter
	PaymentHolds  *PaymentHolds
}

type Manager struct {
	log       *slog.Logger
	client    *control.Client
	runtime   sandboxruntime.Sandboxes
	converger *Converger
	snapshots Snapshots
	meter     UsageMeter
	records   *records
	activity  *activity
	local     *LocalRuntimes
	holds     *PaymentHolds
	reporter  *statusReporter
	current   atomic.Pointer[machinev1alpha1.MachineDesiredState]
	desired   *control.Section[apiclient.MachineSandboxDesiredStateDto]
	workers   *workerPool
}

func NewManager(deps ManagerDependencies) *Manager {
	logger := slog.Default().With(slog.String("component", "sandbox_convergence"))
	service := &Manager{
		log: logger, client: deps.Client, desired: deps.DesiredState, runtime: deps.Runtime, converger: deps.Converger, snapshots: deps.Snapshots, meter: deps.Meter,
		records: newRecords(deps.Records), activity: newActivity(), local: deps.LocalRuntimes, holds: deps.PaymentHolds,
	}
	service.reporter = &statusReporter{
		log: logger, client: deps.Client, runtime: deps.Runtime, records: service.records,
		activity: service.activity, local: deps.LocalRuntimes, document: service.currentDocument,
		trigger: make(chan struct{}, 1),
	}
	return service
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
	stopReporter()
	<-reporterDone
	finalContext, cancelFinal := context.WithTimeout(context.WithoutCancel(ctx), control.RequestTimeout)
	defer cancelFinal()
	manager.reporter.reportLogged(finalContext)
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

func (manager *Manager) currentDocument() *machinev1alpha1.MachineDesiredState {
	return manager.current.Load()
}
