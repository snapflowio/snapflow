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

//go:build windows

package isolation

import (
	"context"
	"errors"
	"fmt"
	"net"
	"net/netip"
	"os"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/fs/datadir"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/network/addressing"
	"github.com/snapflowio/microvm-go/preflight"
)

var errProbeNotSent = errors.New("the stand-in guest never sent the probe, so the boundary is unproven")

func Probe(ctx context.Context, config Config) (outcomes []Outcome, err error) {
	dataDir := strings.TrimSpace(config.DataDir)
	if dataDir == "" {
		return nil, microvm.Errorf(microvm.CodeInvalidRequest, operationProbeIsolation, "the data directory is required")
	}
	directory := datadir.New(dataDir).SystemNetworkProbe()
	if err := os.RemoveAll(directory); err != nil {
		return nil, fmt.Errorf("remove the previous probe network state: %w", err)
	}
	manager := network.NewManager(addressing.Config{
		Probe:               true,
		MachineServicePorts: config.MachineServicePorts,
		StateDirectory:      directory,
		Logger:              preflight.LoggerOrDiscard(config.Logger),
	})
	cleanup := cleanupStack{removedProbeState(directory), runningManager(ctx, manager)}
	defer func() { err = errors.Join(err, cleanup.run()) }()
	if err := manager.Maintain(ctx); err != nil {
		return nil, fmt.Errorf("start the probe network process: %w", err)
	}

	setup, err := buildProbe(ctx, manager, &cleanup, directory)
	if err != nil {
		return nil, err
	}
	first, second := setup.first, setup.second
	probe := func(boundary, source, target string, reachable bool) {
		outcomes = append(outcomes, probeBoundary(ctx, first, boundary, source, target, reachable))
	}
	peerTarget := joinPort(second.allocation.TransitInstance, setup.peerPort)

	probe(BoundaryInternet, "", probeInternetTarget, true)
	for _, address := range setup.machineAddresses {
		probe(BoundaryMachineLAN, "", joinPort(address, setup.machinePort), false)
	}
	probe(BoundaryMachineTransit, "", joinPort(first.allocation.TransitMachine, setup.machinePort), false)
	probe(BoundaryGateway, "", joinPort(addressing.GatewayIP, setup.machinePort), false)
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

	if err := first.addAddress(probeSpoofedIP); err != nil {
		return outcomes, err
	}
	spoofed, err := sentWhile(ctx, manager, first, func() Outcome {
		return probeBoundary(ctx, first, BoundarySpoofedIP, probeSpoofedIP, probeInternetTarget, false)
	})
	return append(outcomes, spoofed), errors.Join(err, ctx.Err())
}

func sentWhile(ctx context.Context, manager *network.Manager, guest probeGuest, check func() Outcome) (Outcome, error) {
	before, err := manager.ReadMeter(ctx, &guest.allocation)
	if err != nil {
		return Outcome{}, fmt.Errorf("read the stand-in guest traffic: %w", err)
	}
	outcome := check()
	after, err := manager.ReadMeter(ctx, &guest.allocation)
	if err != nil {
		return outcome, fmt.Errorf("read the stand-in guest traffic: %w", err)
	}
	if outcome.Err == nil && after.TapEgressBytes == before.TapEgressBytes {
		outcome.Err = errProbeNotSent
	}
	return outcome, nil
}

type probeSetup struct {
	first, second    probeGuest
	machineAddresses []string
	machinePort      int
	peerPort         int
}

func buildProbe(ctx context.Context, manager *network.Manager, cleanup *cleanupStack, directory string) (probeSetup, error) {
	var setup probeSetup
	var err error
	streams := probeStreams(directory)
	if setup.first, err = newProbeGuest(ctx, manager, cleanup, firstProbeInstance, streams); err != nil {
		return setup, err
	}
	if setup.second, err = newProbeGuest(ctx, manager, cleanup, secondProbeInstance, streams); err != nil {
		return setup, err
	}
	if setup.machineAddresses, err = machineLANAddresses(manager.Transit()); err != nil {
		return setup, err
	}
	if setup.machinePort, err = listenOnMachine(ctx, cleanup); err != nil {
		return setup, err
	}
	setup.peerPort, err = setup.second.listen(cleanup)
	return setup, err
}

func runningManager(ctx context.Context, manager *network.Manager) func() error {
	runCtx, stop := context.WithCancel(context.WithoutCancel(ctx))
	stopped := make(chan struct{})
	go func() {
		defer close(stopped)
		manager.Run(runCtx)
	}()
	return func() error {
		stop()
		<-stopped
		return nil
	}
}

func removedProbeState(directory string) func() error {
	return func() error {
		if err := os.RemoveAll(directory); err != nil {
			return fmt.Errorf("remove the probe network state: %w", err)
		}
		return nil
	}
}

func machineLANAddresses(transit netip.Prefix) ([]string, error) {
	interfaces, err := net.Interfaces()
	if err != nil {
		return nil, fmt.Errorf("list machine interfaces: %w", err)
	}
	var addresses []string
	for _, candidate := range interfaces {
		if candidate.Flags&net.FlagUp == 0 || candidate.Flags&net.FlagLoopback != 0 {
			continue
		}
		found, err := interfaceLANAddresses(candidate, transit)
		if err != nil {
			return nil, err
		}
		addresses = append(addresses, found...)
	}
	if len(addresses) == 0 {
		return nil, errors.New("the machine has no non-loopback IPv4 address")
	}
	return addresses, nil
}

func interfaceLANAddresses(candidate net.Interface, transit netip.Prefix) ([]string, error) {
	assigned, err := candidate.Addrs()
	if err != nil {
		return nil, fmt.Errorf("list the addresses of %s: %w", candidate.Name, err)
	}
	var addresses []string
	for _, entry := range assigned {
		prefix, err := netip.ParsePrefix(entry.String())
		if err != nil {
			return nil, fmt.Errorf("parse machine address %q: %w", entry, err)
		}
		address := prefix.Addr()
		if address.Is4() && !address.IsLinkLocalUnicast() && !transit.Contains(address) {
			addresses = append(addresses, address.String())
		}
	}
	return addresses, nil
}
