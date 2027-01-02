// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

//go:build linux

package isolation

import (
	"context"
	"errors"
	"fmt"
	"os"
	"path/filepath"
	"strings"
	"time"

	"github.com/gofrs/flock"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/preflight"
)

const (
	probeLockDirectoryMode = 0o700
	probeLockRetry         = time.Second
)

func Probe(ctx context.Context, config Config) (outcomes []Outcome, err error) {
	dataDir := strings.TrimSpace(config.DataDir)
	if dataDir == "" {
		return nil, microvm.Errorf(microvm.CodeInvalidRequest, operationProbeIsolation, "the data directory is required")
	}
	unlock, err := lockProbe(ctx, dataDir)
	if err != nil {
		return nil, err
	}
	defer func() { err = errors.Join(err, unlock()) }()
	manager := network.NewManager(addressing.Config{
		Probe:               true,
		MachineServicePorts: config.MachineServicePorts,
		Logger:              preflight.LoggerOrDiscard(config.Logger),
	})
	removeMachine := func() error { return manager.RemoveMachine(context.WithoutCancel(ctx)) }
	if err := errors.Join(removeProbeLeftovers(), removeMachine()); err != nil {
		return nil, err
	}
	cleanup := cleanupStack{removeMachine, releasedProbeNetworks(manager)}
	defer func() { err = errors.Join(err, cleanup.run()) }()

	setup, err := buildProbe(ctx, manager, &cleanup)
	if err != nil {
		return nil, err
	}
	first, second := setup.first, setup.second
	probe := func(boundary, source, target string, reachable bool) {
		outcomes = append(outcomes, probeBoundary(ctx, first, boundary, source, target, reachable))
	}
	peerTarget := joinPort(second.allocation.TransitInstance, setup.peerPort)

	probe(BoundaryInternet, "", probeInternetTarget, true)
	probe(BoundaryMachineLAN, "", joinPort(setup.machineAddress, setup.machinePort), false)
	probe(BoundaryMachineTransit, "", joinPort(first.allocation.TransitMachine, setup.machinePort), false)
	probe(BoundaryGateway, "", joinPort(addressing.GatewayIP, setup.gatewayPort), false)
	probe(BoundaryOtherSandbox, "", peerTarget, false)
	if err := manager.SetPublicAddresses(ctx, config.PublicAddresses, config.EdgeAddresses); err != nil {
		return outcomes, fmt.Errorf("protect the machine's public addresses: %w", err)
	}
	for _, address := range config.PublicAddresses {
		probe(BoundaryMachinePublic, "", joinPort(address.String(), setup.machinePort), false)
	}

	for _, stage := range environmentStages() {
		if err := manager.SetEnvironments(ctx, stage.environments); err != nil {
			return outcomes, fmt.Errorf("set the probe environments: %w", err)
		}
		probe(stage.boundary, "", peerTarget, stage.reachable)
	}

	if err := spoofAddress(first); err != nil {
		return outcomes, err
	}
	probe(BoundarySpoofedIP, probeSpoofedIP, probeInternetTarget, false)
	if err := spoofMAC(first); err != nil {
		return outcomes, err
	}
	probe(BoundarySpoofedMAC, "", probeInternetTarget, false)
	return outcomes, ctx.Err()
}

type probeSetup struct {
	first, second  probeGuest
	machineAddress string
	machinePort    int
	gatewayPort    int
	peerPort       int
}

func buildProbe(ctx context.Context, manager *network.Manager, cleanup *cleanupStack) (probeSetup, error) {
	var setup probeSetup
	var err error
	if setup.first, err = newProbeGuest(ctx, manager, cleanup, firstProbeInstance, probeGuestNamespace(firstProbeInstance)); err != nil {
		return setup, err
	}
	if setup.second, err = newProbeGuest(ctx, manager, cleanup, secondProbeInstance, probeGuestNamespace(secondProbeInstance)); err != nil {
		return setup, err
	}
	if setup.machineAddress, err = machineLANAddress(manager.Transit()); err != nil {
		return setup, err
	}
	if setup.machinePort, err = listenOnMachine(ctx, cleanup); err != nil {
		return setup, err
	}
	if setup.gatewayPort, err = listenIn(ctx, cleanup, setup.first.sandbox); err != nil {
		return setup, err
	}
	setup.peerPort, err = listenIn(ctx, cleanup, setup.second.namespace)
	return setup, err
}

func lockProbe(ctx context.Context, dataDir string) (func() error, error) {
	path := datadir.New(dataDir).SystemNetworkProbeLock()
	if err := os.MkdirAll(filepath.Dir(path), probeLockDirectoryMode); err != nil {
		return nil, fmt.Errorf("create the isolation probe lock directory: %w", err)
	}
	lock := flock.New(path)
	if _, err := lock.TryLockContext(ctx, probeLockRetry); err != nil {
		return nil, fmt.Errorf("wait for another isolation probe to finish: %w", err)
	}
	return lock.Unlock, nil
}

func removeProbeLeftovers() error {
	leftovers, err := network.ListNamespaces(addressing.ProbeNamespacePrefix)
	if err != nil {
		return err
	}
	failures := make([]error, 0, len(leftovers))
	for _, name := range leftovers {
		failures = append(failures, network.DeleteNamespace(name))
	}
	return errors.Join(failures...)
}

func releasedProbeNetworks(manager *network.Manager) func() error {
	return func() error {
		manager.WaitReleased()
		return nil
	}
}

func probeGuestNamespace(instanceID string) string {
	return addressing.ProbeNamespacePrefix + strings.TrimPrefix(instanceID, probeInstancePrefix)
}
