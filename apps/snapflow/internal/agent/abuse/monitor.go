// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package abuse

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"slices"
	"sync"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/snapflowio/snapflow/libs/api-client-go/apivalidation"
)

type Runtime interface {
	Inventory(context.Context) ([]microvm.Observation, error)
	AbuseSample(context.Context, string) (microvm.AbuseSample, error)
	ReleasedConnections() microvm.ConnectionReleases
}

type LocalWorkloads interface {
	Local(string) bool
}

const (
	reportAbuseOperation         = "report the machine's workload abuse signals"
	reportConnectionsOperation   = "report the machine's workload connection records"
	abuseReportSchema            = "MachineAbuseReport"
	abuseReportWorkloadsProperty = "workloads"
	workloadAbuseSchema          = "MachineWorkloadAbuse"
	workloadFindingsProperty     = "findings"
	workloadConnectionsSchema    = "MachineWorkloadConnections"
	connectionFlowsProperty      = "flows"
)

func reportAbuseSignals(ctx context.Context, client *control.Client, report apiclient.MachineAbuseReport) error {
	response, err := client.ReportMachineAbuseSignalsWithResponse(ctx, report)
	return apierror.CheckResponse(reportAbuseOperation, response, err)
}

func reportConnections(ctx context.Context, client *control.Client, report apiclient.MachineConnectionReport) error {
	response, err := client.ReportMachineConnectionsWithResponse(ctx, report)
	return apierror.CheckResponse(reportConnectionsOperation, response, err)
}

type abuseWindow struct {
	observedAt time.Time
	workloads  []apiclient.MachineWorkloadAbuse
}

type Monitor struct {
	unsent       []abuseWindow
	runtime      Runtime
	local        LocalWorkloads
	client       *control.Client
	logger       *slog.Logger
	histories    map[uuid.UUID]*history
	connections  *connectionLedger
	outbox       *connectionQueue
	unbaselined  map[uuid.UUID]struct{}
	reportLimit  int
	findingLimit int
}

func NewMonitor(runtime Runtime, local LocalWorkloads, client *control.Client) (*Monitor, error) {
	reportLimit, err := apivalidation.MaximumItems(abuseReportSchema, abuseReportWorkloadsProperty)
	if err != nil {
		return nil, err
	}
	findingLimit, err := apivalidation.MaximumItems(workloadAbuseSchema, workloadFindingsProperty)
	if err != nil {
		return nil, err
	}
	flowLimit, err := apivalidation.MaximumItems(workloadConnectionsSchema, connectionFlowsProperty)
	if err != nil {
		return nil, err
	}
	logger := slog.Default()
	return &Monitor{
		runtime: runtime, local: local, client: client, logger: logger, reportLimit: reportLimit, findingLimit: findingLimit,
		histories: make(map[uuid.UUID]*history), connections: newConnectionLedger(time.Now(), flowLimit),
		outbox: newConnectionQueue(logger),
	}, nil
}

func (monitor *Monitor) Run(ctx context.Context) error {
	var sender sync.WaitGroup
	sender.Go(func() { monitor.outbox.run(ctx, monitor.client) })
	defer sender.Wait()
	ticker := time.NewTicker(Window)
	defer ticker.Stop()
	for {
		if err := monitor.evaluate(ctx); err != nil && ctx.Err() == nil {
			monitor.logger.WarnContext(ctx, "Failed to evaluate workload abuse signals", "error", err)
		}
		select {
		case <-ctx.Done():
			return nil
		case <-ticker.C:
		}
	}
}

func (monitor *Monitor) evaluate(ctx context.Context) error {
	monitor.connections.beginPass(time.Now())
	err := monitor.sampleWorkloads(ctx)
	monitor.recordConnections(ctx, time.Now())
	return err
}

func (monitor *Monitor) sampleWorkloads(ctx context.Context) error {
	observations, err := monitor.runtime.Inventory(ctx)
	if err != nil {
		monitor.connections.degrade()
		return fmt.Errorf("list workloads: %w", err)
	}
	report := apiclient.MachineAbuseReport{ObservedAt: time.Now().UTC(), Workloads: []apiclient.MachineWorkloadAbuse{}}
	if monitor.unbaselined == nil {
		monitor.unbaselined = workloadIDs(observations)
	}
	present := make(map[uuid.UUID]struct{}, len(observations))
	var failures []error
	for _, observation := range observations {
		if err := monitor.sampleObservation(ctx, observation, present, &report); err != nil {
			monitor.connections.degrade()
			failures = append(failures, err)
		}
	}
	for id := range monitor.histories {
		if _, ok := present[id]; !ok {
			delete(monitor.histories, id)
		}
	}
	for id := range monitor.unbaselined {
		if _, ok := present[id]; !ok {
			delete(monitor.unbaselined, id)
		}
	}
	monitor.connections.retain(present)
	if len(report.Workloads) > 0 {
		monitor.unsent = appendBounded(monitor.unsent, abuseWindow{observedAt: report.ObservedAt, workloads: report.Workloads}, unsentAbuseWindows)
	}
	failures = append(failures, monitor.flushFindings(ctx))
	return errors.Join(failures...)
}

func workloadIDs(observations []microvm.Observation) map[uuid.UUID]struct{} {
	ids := make(map[uuid.UUID]struct{}, len(observations))
	for _, observation := range observations {
		if id, err := uuid.Parse(observation.ID); err == nil {
			ids[id] = struct{}{}
		}
	}
	return ids
}

func (monitor *Monitor) flushFindings(ctx context.Context) error {
	if len(monitor.unsent) == 0 {
		return nil
	}
	chunks, oversized, err := control.ChunkByBudget(monitor.pendingFindings(), monitor.reportLimit)
	if err != nil {
		return fmt.Errorf("encode the workload abuse findings: %w", err)
	}
	settled := make(map[uuid.UUID]bool)
	for _, entry := range oversized {
		monitor.logger.WarnContext(ctx, "Dropped workload abuse findings larger than one report allows",
			"workload_id", entry.WorkloadId, "budget", control.ReportBodyBudget)
		settled[entry.WorkloadId] = true
	}
	err = monitor.sendFindings(ctx, chunks, settled)
	monitor.forget(settled)
	return err
}

func (monitor *Monitor) sendFindings(
	ctx context.Context,
	chunks [][]apiclient.MachineWorkloadAbuse,
	settled map[uuid.UUID]bool,
) error {
	observedAt := monitor.unsent[0].observedAt
	var refusals []error
	for index, chunk := range chunks {
		err := reportAbuseSignals(ctx, monitor.client, apiclient.MachineAbuseReport{ObservedAt: observedAt, Workloads: chunk})
		if err != nil && !control.IsRefusal(err) {
			for _, pending := range chunks[index:] {
				markSettled(settled, pending, false)
			}
			return errors.Join(append(refusals, err)...)
		}
		if err != nil {
			refusals = append(refusals, err)
		}
		markSettled(settled, chunk, true)
	}
	return errors.Join(refusals...)
}

func markSettled(settled map[uuid.UUID]bool, entries []apiclient.MachineWorkloadAbuse, delivered bool) {
	for _, entry := range entries {
		if _, known := settled[entry.WorkloadId]; !delivered || !known {
			settled[entry.WorkloadId] = delivered
		}
	}
}

func (monitor *Monitor) pendingFindings() []apiclient.MachineWorkloadAbuse {
	var order []uuid.UUID
	merged := make(map[uuid.UUID][]apiclient.MachineAbuseFinding)
	for _, window := range monitor.unsent {
		for _, reported := range window.workloads {
			if _, seen := merged[reported.WorkloadId]; !seen {
				order = append(order, reported.WorkloadId)
			}
			merged[reported.WorkloadId] = append(merged[reported.WorkloadId], reported.Findings...)
		}
	}
	entries := make([]apiclient.MachineWorkloadAbuse, 0, len(order))
	for _, workloadID := range order {
		for findings := range slices.Chunk(merged[workloadID], monitor.findingLimit) {
			entries = append(entries, apiclient.MachineWorkloadAbuse{WorkloadId: workloadID, Findings: findings})
		}
	}
	return entries
}

func (monitor *Monitor) forget(settled map[uuid.UUID]bool) {
	kept := monitor.unsent[:0]
	for _, window := range monitor.unsent {
		window.workloads = slices.DeleteFunc(window.workloads, func(reported apiclient.MachineWorkloadAbuse) bool {
			return settled[reported.WorkloadId]
		})
		if len(window.workloads) > 0 {
			kept = append(kept, window)
		}
	}
	clear(monitor.unsent[len(kept):])
	monitor.unsent = kept
}

func (monitor *Monitor) sample(ctx context.Context, id string) (microvm.AbuseSample, error) {
	sampleContext, cancel := context.WithTimeout(ctx, abuseSampleTimeout)
	defer cancel()
	return monitor.runtime.AbuseSample(sampleContext, id)
}

func (monitor *Monitor) sampleObservation(
	ctx context.Context,
	observation microvm.Observation,
	present map[uuid.UUID]struct{},
	report *apiclient.MachineAbuseReport,
) error {
	if monitor.local.Local(observation.ID) {
		return nil
	}
	if observation.BuildTenant != "" {
		return monitor.sampleBuilder(ctx, observation, present)
	}
	if !observation.ControlPlaneManaged {
		return nil
	}
	workloadID, err := uuid.Parse(observation.ID)
	if err != nil {
		return fmt.Errorf("parse workload ID %q: %w", observation.ID, err)
	}
	present[workloadID] = struct{}{}
	findings, err := monitor.findings(ctx, workloadID)
	if err != nil {
		return err
	}
	if len(findings) > 0 {
		report.Workloads = append(report.Workloads, apiclient.MachineWorkloadAbuse{WorkloadId: workloadID, Findings: findings})
	}
	return nil
}

func (monitor *Monitor) findings(ctx context.Context, workloadID uuid.UUID) ([]apiclient.MachineAbuseFinding, error) {
	sample, err := monitor.sample(ctx, workloadID.String())
	if errors.Is(err, microvm.ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("sample workload %s: %w", workloadID, err)
	}
	monitor.connections.observe(workloadSubject(workloadID), sample)
	previous, known := monitor.histories[workloadID]
	if known {
		return previous.evaluate(sample), nil
	}
	if _, owed := monitor.unbaselined[workloadID]; owed {
		delete(monitor.unbaselined, workloadID)
		monitor.histories[workloadID] = newHistory(sample)
		return nil, nil
	}
	fresh := newHistory(microvm.AbuseSample{})
	monitor.histories[workloadID] = fresh
	return fresh.evaluate(sample), nil
}

func (monitor *Monitor) sampleBuilder(ctx context.Context, observation microvm.Observation, present map[uuid.UUID]struct{}) error {
	builder, err := parseWorkload(observation.ID, observation.BuildTenant)
	if err != nil {
		return err
	}
	present[builder.id] = struct{}{}
	sample, err := monitor.sample(ctx, observation.ID)
	if errors.Is(err, microvm.ErrNotFound) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("sample builder %s: %w", builder.id, err)
	}
	monitor.connections.observe(builder, sample)
	return nil
}
