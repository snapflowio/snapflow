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

package preflight

import (
	"context"
	"errors"
	"fmt"
	"net"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/network"
	"github.com/snapflowio/microvm-go/internal/network/nftrules"
	"github.com/vishvananda/netns"
)

const (
	probeInstancePrefix       = "5afe0000-0000-4000-8000-"
	firstProbeInstance        = probeInstancePrefix + "00000000000a"
	secondProbeInstance       = probeInstancePrefix + "00000000000b"
	probeGuestNamespacePrefix = "sfprobe-"
	probeNamespacePrefix      = "sfprobe-sandbox-"
	probeInternetTarget       = "1.1.1.1:80"
	probeDialTimeout          = 3 * time.Second
	operationProbeIsolation   = "probe isolation"
)

func ProbeIsolation(ctx context.Context, config IsolationConfig) (outcomes []IsolationOutcome, err error) {
	if err := refuseWhileInstancesExist(); err != nil {
		return nil, err
	}
	if err := removeProbeLeftovers(); err != nil {
		return nil, err
	}
	manager := network.NewManager(network.Config{
		NamespacePrefix:     probeNamespacePrefix,
		MachineServicePorts: config.MachineServicePorts,
		Logger:              loggerOrDiscard(config.Logger),
	})
	cleanup := cleanupStack{nftrules.RemoveMachine, releasedProbeNetworks(manager)}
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
	probe(BoundaryGateway, "", joinPort(network.GatewayIP, setup.gatewayPort), false)
	probe(BoundaryOtherSandbox, "", peerTarget, false)
	if err := manager.SetPublicAddresses(ctx, config.PublicAddresses); err != nil {
		return outcomes, fmt.Errorf("protect the machine's public addresses: %w", err)
	}
	for _, address := range config.PublicAddresses {
		probe(BoundaryMachinePublic, "", joinPort(address.String(), setup.machinePort), false)
	}

	for _, binding := range []network.PolicyBinding{
		first.binding(second.allocation.TransitInstance),
		second.binding(first.allocation.TransitInstance),
	} {
		if err := manager.ApplyEgressPolicy(ctx, binding); err != nil {
			return outcomes, fmt.Errorf("link probe sandboxes as peers: %w", err)
		}
	}
	probe(BoundaryLinkedPeer, "", peerTarget, true)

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
	if setup.machinePort, err = listenIn(ctx, cleanup, netns.None()); err != nil {
		return setup, err
	}
	if setup.gatewayPort, err = listenIn(ctx, cleanup, setup.first.sandbox); err != nil {
		return setup, err
	}
	setup.peerPort, err = listenIn(ctx, cleanup, setup.second.namespace)
	return setup, err
}

func probeBoundary(ctx context.Context, guest probeGuest, boundary, source, target string, reachable bool) IsolationOutcome {
	outcome := IsolationOutcome{Boundary: boundary, Target: target, Reachable: reachable}
	err := dialFrom(ctx, guest, source, target)
	switch {
	case reachable && err != nil:
		outcome.Err = fmt.Errorf("guest could not reach %s: %w", target, err)
	case !reachable && err == nil:
		outcome.Err = fmt.Errorf("guest reached %s, which its namespace must block", target)
	}
	return outcome
}

func refuseWhileInstancesExist() error {
	running, err := network.ListNamespaces(network.NamespacePrefix)
	if err != nil {
		return err
	}
	if len(running) > 0 {
		return microvm.Errorf(
			microvm.CodeInstancesRunning,
			operationProbeIsolation,
			"instance network namespaces exist (%s); stop Snapflow before probing isolation, "+
				"because the probe rewrites the shared machine network table",
			strings.Join(running, ", "),
		)
	}
	return nil
}

func removeProbeLeftovers() error {
	leftovers, err := network.ListNamespaces(probeGuestNamespacePrefix)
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
	return probeGuestNamespacePrefix + strings.TrimPrefix(instanceID, probeInstancePrefix)
}

func joinPort(address string, port int) string { return net.JoinHostPort(address, strconv.Itoa(port)) }
