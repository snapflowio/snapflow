// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package daemon

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/snapflow/internal/agent/presence"
	"github.com/snapflowio/snapflow/internal/agent/readiness"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	healthcheckOperation = "publish machine healthcheck"
	readinessOperation   = "publish machine readiness"
	agentServiceName     = "snapflow"
)

type healthReporterConfig struct {
	Version          string
	SSHHostPublicKey string
	Client           *control.Client
	Collector        readiness.Collector
	Runtime          readiness.Runtime
	Inventory        MachineInventory
	Presence         *presence.Watcher
}

type healthReporter struct {
	log              *slog.Logger
	collector        readiness.Collector
	client           *control.Client
	runtime          readiness.Runtime
	sshHostPublicKey string
	version          string
	inventory        MachineInventory
	presence         *presence.Watcher
	limits           readiness.Limits
}

func newHealthReporter(cfg healthReporterConfig) (*healthReporter, error) {
	limits, err := readiness.ContractLimits()
	if err != nil {
		return nil, fmt.Errorf("resolve machine readiness limits: %w", err)
	}
	return &healthReporter{
		log:              slog.Default().With(slog.String("component", "healthcheck")),
		client:           cfg.Client,
		collector:        cfg.Collector,
		runtime:          cfg.Runtime,
		sshHostPublicKey: cfg.SSHHostPublicKey,
		version:          cfg.Version,
		inventory:        cfg.Inventory,
		presence:         cfg.Presence,
		limits:           limits,
	}, nil
}

func (s *healthReporter) Run(ctx context.Context) error {
	ticker := time.NewTicker(control.ReportInterval)
	defer ticker.Stop()
	for {
		select {
		case <-ctx.Done():
			s.log.InfoContext(ctx, "Healthcheck loop stopped")
			return nil
		case <-ticker.C:
		case <-s.presence.Changed():
		}
		if err := s.ReportReady(ctx); err != nil {
			s.log.WarnContext(ctx, "Failed to send healthcheck", "error", err)
		}
	}
}

func (s *healthReporter) ReportReady(ctx context.Context) error {
	healthcheck, collectErr := s.collectWithin(ctx)
	if collectErr != nil {
		healthcheck = readiness.Unhealthy(s.version, agentServiceName, collectErr, s.limits)
	}
	requestContext, cancel := context.WithTimeout(ctx, control.ReportInterval)
	defer cancel()
	response, err := s.client.MachineHealthcheckWithResponse(requestContext, healthcheck)
	if err := apierror.CheckResponse(healthcheckOperation, response, err); err != nil {
		return errors.Join(collectErr, err)
	}
	if collectErr != nil {
		return fmt.Errorf("reported the agent unhealthy: %w", collectErr)
	}
	s.log.DebugContext(requestContext, "Healthcheck sent successfully")
	return nil
}

func (s *healthReporter) collectWithin(ctx context.Context) (apiclient.MachineHealthcheck, error) {
	collectContext, cancel := context.WithTimeout(ctx, control.ReportInterval)
	defer cancel()
	return s.collect(collectContext)
}

func (s *healthReporter) collect(ctx context.Context) (apiclient.MachineHealthcheck, error) {
	machineInventory, err := s.inventory(ctx)
	if err != nil {
		return apiclient.MachineHealthcheck{}, fmt.Errorf("collect the machine inventory: %w", err)
	}
	return readiness.BuildPayload(ctx, readiness.PayloadConfig{
		State: apiclient.MachineReadinessStateReady, Version: s.version,
		Runtime: s.runtime, Collector: s.collector, SSHHostPublicKey: s.sshHostPublicKey,
		InventoryDigest: machineInventory.InventoryDigest, Limits: s.limits,
	})
}

func reportReadiness(
	ctx context.Context,
	client *control.Client,
	version string,
	state apiclient.MachineReadinessState,
	reason string,
) error {
	limits, err := readiness.ContractLimits()
	if err != nil {
		return fmt.Errorf("resolve machine readiness limits: %w", err)
	}
	response, err := client.MachineHealthcheckWithResponse(ctx, readiness.Healthcheck(version, state, reason, limits))
	return apierror.CheckResponse(readinessOperation, response, err)
}
