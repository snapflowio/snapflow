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
	reportAbuseOperation         = "report the machine's sandbox abuse signals"
	reportConnectionsOperation   = "report the machine's sandbox connection records"
	abuseReportSchema            = "MachineAbuseReport"
	abuseReportSandboxesProperty = "sandboxes"
	sandboxAbuseSchema           = "MachineSandboxAbuse"
	sandboxFindingsProperty      = "findings"
	sandboxConnectionsSchema     = "MachineSandboxConnections"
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
	sandboxes  []apiclient.MachineSandboxAbuse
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
	primed       bool
	reportLimit  int
	findingLimit int
}

func NewMonitor(runtime Runtime, local LocalWorkloads, client *control.Client) (*Monitor, error) {
	reportLimit, err := apivalidation.MaximumItems(abuseReportSchema, abuseReportSandboxesProperty)
	if err != nil {
		return nil, err
	}
	findingLimit, err := apivalidation.MaximumItems(sandboxAbuseSchema, sandboxFindingsProperty)
	if err != nil {
		return nil, err
	}
	flowLimit, err := apivalidation.MaximumItems(sandboxConnectionsSchema, connectionFlowsProperty)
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
			monitor.logger.WarnContext(ctx, "Failed to evaluate sandbox abuse signals", "error", err)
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
	err := monitor.sampleSandboxes(ctx)
	monitor.recordConnections(ctx, time.Now())
	return err
}

func (monitor *Monitor) sampleSandboxes(ctx context.Context) error {
	observations, err := monitor.runtime.Inventory(ctx)
	if err != nil {
		monitor.connections.degrade()
		return fmt.Errorf("list sandboxes: %w", err)
	}
	report := apiclient.MachineAbuseReport{ObservedAt: time.Now().UTC(), Sandboxes: []apiclient.MachineSandboxAbuse{}}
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
	monitor.connections.retain(present)
	monitor.primed = true
	if len(report.Sandboxes) > 0 {
		monitor.unsent = appendBounded(monitor.unsent, abuseWindow{observedAt: report.ObservedAt, sandboxes: report.Sandboxes}, unsentAbuseWindows)
	}
	failures = append(failures, monitor.flushFindings(ctx))
	return errors.Join(failures...)
}

func (monitor *Monitor) flushFindings(ctx context.Context) error {
	if len(monitor.unsent) == 0 {
		return nil
	}
	chunks, oversized, err := control.ChunkByBudget(monitor.pendingFindings(), monitor.reportLimit)
	if err != nil {
		return fmt.Errorf("encode the sandbox abuse findings: %w", err)
	}
	settled := make(map[uuid.UUID]bool)
	for _, entry := range oversized {
		monitor.logger.WarnContext(ctx, "Dropped sandbox abuse findings larger than one report allows",
			"sandbox_id", entry.SandboxId, "budget", control.ReportBodyBudget)
		settled[entry.SandboxId] = true
	}
	err = monitor.sendFindings(ctx, chunks, settled)
	monitor.forget(settled)
	return err
}

func (monitor *Monitor) sendFindings(
	ctx context.Context,
	chunks [][]apiclient.MachineSandboxAbuse,
	settled map[uuid.UUID]bool,
) error {
	observedAt := monitor.unsent[0].observedAt
	var refusals []error
	for index, chunk := range chunks {
		err := reportAbuseSignals(ctx, monitor.client, apiclient.MachineAbuseReport{ObservedAt: observedAt, Sandboxes: chunk})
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

func markSettled(settled map[uuid.UUID]bool, entries []apiclient.MachineSandboxAbuse, delivered bool) {
	for _, entry := range entries {
		if _, known := settled[entry.SandboxId]; !delivered || !known {
			settled[entry.SandboxId] = delivered
		}
	}
}

func (monitor *Monitor) pendingFindings() []apiclient.MachineSandboxAbuse {
	var order []uuid.UUID
	merged := make(map[uuid.UUID][]apiclient.MachineAbuseFinding)
	for _, window := range monitor.unsent {
		for _, sandbox := range window.sandboxes {
			if _, seen := merged[sandbox.SandboxId]; !seen {
				order = append(order, sandbox.SandboxId)
			}
			merged[sandbox.SandboxId] = append(merged[sandbox.SandboxId], sandbox.Findings...)
		}
	}
	entries := make([]apiclient.MachineSandboxAbuse, 0, len(order))
	for _, sandboxID := range order {
		for findings := range slices.Chunk(merged[sandboxID], monitor.findingLimit) {
			entries = append(entries, apiclient.MachineSandboxAbuse{SandboxId: sandboxID, Findings: findings})
		}
	}
	return entries
}

func (monitor *Monitor) forget(settled map[uuid.UUID]bool) {
	kept := monitor.unsent[:0]
	for _, window := range monitor.unsent {
		window.sandboxes = slices.DeleteFunc(window.sandboxes, func(sandbox apiclient.MachineSandboxAbuse) bool {
			return settled[sandbox.SandboxId]
		})
		if len(window.sandboxes) > 0 {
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
	sandboxID, err := uuid.Parse(observation.ID)
	if err != nil {
		return fmt.Errorf("parse sandbox ID %q: %w", observation.ID, err)
	}
	present[sandboxID] = struct{}{}
	findings, err := monitor.findings(ctx, sandboxID)
	if err != nil {
		return err
	}
	if len(findings) > 0 {
		report.Sandboxes = append(report.Sandboxes, apiclient.MachineSandboxAbuse{SandboxId: sandboxID, Findings: findings})
	}
	return nil
}

func (monitor *Monitor) findings(ctx context.Context, sandboxID uuid.UUID) ([]apiclient.MachineAbuseFinding, error) {
	sample, err := monitor.sample(ctx, sandboxID.String())
	if errors.Is(err, microvm.ErrNotFound) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("sample sandbox %s: %w", sandboxID, err)
	}
	monitor.connections.observe(sandboxWorkload(sandboxID), sample)
	previous, known := monitor.histories[sandboxID]
	if known {
		return previous.evaluate(sample), nil
	}
	if !monitor.primed {
		monitor.histories[sandboxID] = newHistory(sample)
		return nil, nil
	}
	fresh := newHistory(microvm.AbuseSample{})
	monitor.histories[sandboxID] = fresh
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
