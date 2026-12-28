// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package guestenv

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"slices"
	"sync"
	"time"

	"github.com/snapflowio/microvm-go/guest"
)

const containerStartTimeout = 30 * time.Second

var (
	ErrContainerNotRunning = errors.New("the container is not running")
	ErrContainerNotNamed   = errors.New("several containers are running and none was named")
)

type Container string

const OnlyContainer Container = ""

const containerParameter = "container"

func RequestedContainer(request *http.Request) Container {
	return Container(request.URL.Query().Get(containerParameter))
}

type containerRegistry struct {
	mu        sync.Mutex
	processes []guest.ContainerProcess
	changed   chan struct{}
}

//nolint:gochecknoglobals // the lifecycle socket and every spawn site share the running containers of this guest
var containers = &containerRegistry{changed: make(chan struct{})}

func SetContainers(processes []guest.ContainerProcess) {
	containers.mu.Lock()
	defer containers.mu.Unlock()
	containers.processes = slices.Clone(processes)
	close(containers.changed)
	containers.changed = make(chan struct{})
}

func ContainerRootfs(ctx context.Context) (string, error) {
	process, err := containers.await(OnlyContainer, ctx.Done())
	if err != nil {
		return "", err
	}
	return process.Rootfs, nil
}

func (c Container) Environment() ([]string, error) {
	process, err := c.process()
	if err != nil {
		return nil, err
	}
	return slices.Clone(process.Env), nil
}

func (c Container) process() (guest.ContainerProcess, error) {
	expired := make(chan struct{})
	timer := time.AfterFunc(containerStartTimeout, func() { close(expired) })
	defer timer.Stop()
	return containers.await(c, expired)
}

func (r *containerRegistry) await(container Container, abandoned <-chan struct{}) (guest.ContainerProcess, error) {
	for {
		r.mu.Lock()
		processes, changed := r.processes, r.changed
		r.mu.Unlock()
		if len(processes) > 0 {
			return container.among(processes)
		}
		select {
		case <-changed:
		case <-abandoned:
			return guest.ContainerProcess{}, ErrContainerNotRunning
		}
	}
}

func (c Container) among(processes []guest.ContainerProcess) (guest.ContainerProcess, error) {
	if c == OnlyContainer {
		if len(processes) > 1 {
			return guest.ContainerProcess{}, ErrContainerNotNamed
		}
		return processes[0], nil
	}
	index := slices.IndexFunc(processes, func(process guest.ContainerProcess) bool { return process.Name == string(c) })
	if index < 0 {
		return guest.ContainerProcess{}, fmt.Errorf("%w: %s", ErrContainerNotRunning, c)
	}
	return processes[index], nil
}
