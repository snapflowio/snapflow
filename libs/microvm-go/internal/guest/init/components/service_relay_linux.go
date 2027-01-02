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

package components

import (
	"context"
	"errors"
	"fmt"
	"net"
	"slices"
	"strconv"
	"sync"
	"syscall"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/control"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/tunnel-go/reconnect"
	"github.com/snapflowio/tunnel-go/streamio"
)

const (
	serviceRelayDialTimeout = 5 * time.Second
	ServiceSocketNetwork    = "unix"
	serviceLoopbackNetwork  = "tcp"
	serviceDecimalBase      = 10
)

type serviceRelayDialer func(context.Context) (net.Conn, error)

type Relays struct {
	relays []*Relay
	errors chan error
}

type Relay struct {
	service       guest.Service
	listener      net.Listener
	dial          serviceRelayDialer
	errors        chan<- error
	ctx           context.Context
	cancel        context.CancelFunc
	done          chan struct{}
	closeOnce     sync.Once
	connectionsMu sync.Mutex
	connections   map[net.Conn]struct{}
}

func StartRelays(platform guestconfig.Platform, cfg *guestconfig.Boot) (*Relays, error) {
	services := automaticPlatformServices(cfg)
	relays := &Relays{
		relays: make([]*Relay, 0, len(services)),
		errors: make(chan error, len(services)),
	}
	for _, service := range services {
		listener, err := guestcontrol.ListenPort(platform, service.Port)
		if err != nil {
			return nil, errors.Join(
				fmt.Errorf("listen for platform service %q on port %d: %w", service.Name, service.Port, err),
				relays.Close(),
			)
		}
		relay := NewRelay(service, listener, serviceDialer(service), relays.errors)
		relays.relays = append(relays.relays, relay)
		go relay.Serve()
	}
	return relays, nil
}

func serviceDialer(service guest.Service) serviceRelayDialer {
	network, address := ServiceSocketNetwork, guest.ServiceSocketPath(service.Name)
	if service.Loopback {
		network = serviceLoopbackNetwork
		address = net.JoinHostPort(guest.ServiceLoopbackAddress, strconv.FormatUint(uint64(service.Port), serviceDecimalBase))
	}
	return func(ctx context.Context) (net.Conn, error) {
		return (&net.Dialer{}).DialContext(ctx, network, address)
	}
}

func automaticPlatformServices(cfg *guestconfig.Boot) []guest.Service {
	seenPorts := make(map[uint32]struct{})
	services := slices.Clone(cfg.Services)
	for _, service := range services {
		seenPorts[service.Port] = struct{}{}
	}
	for _, component := range platformComponents(cfg) {
		if !component.Activation.StartsAutomatically() {
			continue
		}
		for _, service := range component.Services {
			if _, exists := seenPorts[service.Port]; exists {
				continue
			}
			seenPorts[service.Port] = struct{}{}
			services = append(services, service)
		}
	}
	return services
}

func NewRelay(
	service guest.Service,
	listener net.Listener,
	dial serviceRelayDialer,
	errors chan<- error,
) *Relay {
	ctx, cancel := context.WithCancel(context.Background())
	return &Relay{
		service:     service,
		listener:    listener,
		dial:        dial,
		errors:      errors,
		ctx:         ctx,
		cancel:      cancel,
		done:        make(chan struct{}),
		connections: make(map[net.Conn]struct{}),
	}
}

func (relays *Relays) Errors() <-chan error {
	return relays.errors
}

func (relays *Relays) Close() error {
	var closeErr error
	for _, relay := range relays.relays {
		closeErr = errors.Join(closeErr, relay.Close())
	}
	return closeErr
}

func (relay *Relay) Serve() {
	defer close(relay.done)
	acceptRetry := reconnect.NewAcceptRetry()
	for {
		connection, err := relay.listener.Accept()
		if err != nil {
			if acceptRetry.Wait(relay.ctx, err) {
				logging.Log("platform service %q relay accept failed; retrying: %v", relay.service.Name, err)
				continue
			}
			if relay.ctx.Err() == nil {
				relay.errors <- fmt.Errorf("accept platform service %q connection: %w", relay.service.Name, err)
			}
			return
		}
		acceptRetry.Reset()
		relay.track(connection)
		go relay.forward(connection)
	}
}

func (relay *Relay) forward(source net.Conn) {
	defer relay.untrack(source)
	defer closeConnection(source, relay.service.Name, "client")

	ctx, cancel := context.WithTimeout(context.Background(), serviceRelayDialTimeout)
	target, err := relay.dial(ctx)
	cancel()
	if err != nil {
		logging.Log("platform service %q relay could not connect to the service: %v", relay.service.Name, err)
		return
	}
	defer closeConnection(target, relay.service.Name, "service")
	relay.track(target)
	defer relay.untrack(target)

	if err := streamio.ProxyBidirectional(source, target); err != nil && relayFailure(err) {
		logging.Log("platform service %q relay stopped with an I/O error: %v", relay.service.Name, err)
	}
}

func relayFailure(err error) bool {
	var joined interface{ Unwrap() []error }
	if errors.As(err, &joined) {
		return slices.ContainsFunc(joined.Unwrap(), relayFailure)
	}
	return !errors.Is(err, net.ErrClosed) && !errors.Is(err, syscall.ENOTCONN)
}

func closeConnection(connection net.Conn, serviceName, endpoint string) {
	if err := connection.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
		logging.Log("platform service %q relay failed to close %s connection: %v", serviceName, endpoint, err)
	}
}

func (relay *Relay) Close() error {
	var closeErr error
	relay.closeOnce.Do(func() {
		relay.cancel()
		if err := relay.listener.Close(); err != nil && !errors.Is(err, net.ErrClosed) {
			closeErr = fmt.Errorf("close platform service %q listener: %w", relay.service.Name, err)
		}
		relay.closeTracked()
		<-relay.done
	})
	return closeErr
}

func (relay *Relay) track(connection net.Conn) {
	relay.connectionsMu.Lock()
	defer relay.connectionsMu.Unlock()
	relay.connections[connection] = struct{}{}
}

func (relay *Relay) untrack(connection net.Conn) {
	relay.connectionsMu.Lock()
	defer relay.connectionsMu.Unlock()
	delete(relay.connections, connection)
}

func (relay *Relay) closeTracked() {
	relay.connectionsMu.Lock()
	defer relay.connectionsMu.Unlock()
	for connection := range relay.connections {
		closeConnection(connection, relay.service.Name, "active")
	}
}
