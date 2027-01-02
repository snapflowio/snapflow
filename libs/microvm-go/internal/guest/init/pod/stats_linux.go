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

package pod

import (
	"errors"
	"fmt"
	"io/fs"
	"os"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/guest/init/cgroup"
	"github.com/snapflowio/microvm-go/internal/guest/init/logging"
	"github.com/snapflowio/microvm-go/internal/guest/init/network"
)

const (
	memoryInfoPath        = "/proc/meminfo"
	memoryTotalField      = "MemTotal:"
	memoryInfoUnitBytes   = 1024
	networkDevicesPathFmt = "/proc/%d/net/dev"
	networkInterfaceEnd   = ":"

	networkReceiveBytesCol  = 0
	networkTransmitBytesCol = 8
	networkCounterColumns   = 16
)

type networkTraffic struct {
	received    uint64
	transmitted uint64
}

func (p *Supervisor) PodStats() guest.PodStats {
	stats := guest.PodStats{SampledAt: time.Now().UTC(), Containers: []guest.ContainerStats{}}
	containers := p.configuredContainers()
	if len(containers) == 0 {
		return stats
	}
	memoryTotal, err := readMemoryTotal()
	if err != nil {
		logging.Log("read the guest memory total: %v", err)
	}
	for _, container := range containers {
		containerStats, err := container.stats(memoryTotal)
		if err != nil {
			logging.Log("sample container %q: %v", container.name(), err)
			continue
		}
		stats.Containers = append(stats.Containers, containerStats)
	}
	return stats
}

func (c *containerSupervisor) stats(memoryTotal uint64) (guest.ContainerStats, error) {
	stats := guest.ContainerStats{Name: c.name(), MemoryLimitBytes: memoryTotal}
	usage, err := c.runtime.cgroup.Usage(memoryTotal)
	if errors.Is(err, fs.ErrNotExist) {
		return stats, nil
	}
	if err != nil {
		return guest.ContainerStats{}, err
	}
	stats.CPUUsageMicros, stats.MemoryBytes, stats.MemoryLimitBytes = usage.CPUMicros, usage.Memory, usage.MemoryLimit
	stats.BlockReadBytes, stats.BlockWriteBytes, stats.Pids = usage.BlockRead, usage.BlockWrite, usage.Pids
	process, running := c.process()
	if !running {
		return stats, nil
	}
	traffic, err := readNetworkTraffic(process.PID)
	if errors.Is(err, fs.ErrNotExist) {
		return stats, nil
	}
	if err != nil {
		return guest.ContainerStats{}, err
	}
	stats.NetworkRxBytes, stats.NetworkTxBytes = traffic.received, traffic.transmitted
	return stats, nil
}

func readMemoryTotal() (uint64, error) {
	data, err := os.ReadFile(memoryInfoPath)
	if err != nil {
		return 0, fmt.Errorf("read %s: %w", memoryInfoPath, err)
	}
	for line := range strings.Lines(string(data)) {
		fields := strings.Fields(line)
		if len(fields) < 2 || fields[0] != memoryTotalField {
			continue
		}
		kibibytes, err := cgroup.ParseCounter(fields[1])
		if err != nil {
			return 0, fmt.Errorf("parse %s %s: %w", memoryInfoPath, memoryTotalField, err)
		}
		return kibibytes * memoryInfoUnitBytes, nil
	}
	return 0, fmt.Errorf("%s has no %s field", memoryInfoPath, memoryTotalField)
}

func readNetworkTraffic(pid int) (networkTraffic, error) {
	path := fmt.Sprintf(networkDevicesPathFmt, pid)
	data, err := os.ReadFile(path)
	if err != nil {
		return networkTraffic{}, fmt.Errorf("read %s: %w", path, err)
	}
	var traffic networkTraffic
	for line := range strings.Lines(string(data)) {
		name, counters, found := strings.Cut(line, networkInterfaceEnd)
		fields := strings.Fields(counters)
		if !found || strings.TrimSpace(name) == network.LoopbackInterface || len(fields) < networkCounterColumns {
			continue
		}
		received, receivedErr := strconv.ParseUint(fields[networkReceiveBytesCol], cgroup.CounterBase, cgroup.CounterBits)
		transmitted, transmittedErr := strconv.ParseUint(fields[networkTransmitBytesCol], cgroup.CounterBase, cgroup.CounterBits)
		if err := errors.Join(receivedErr, transmittedErr); err != nil {
			return networkTraffic{}, fmt.Errorf("parse %s: %w", path, err)
		}
		traffic.received += received
		traffic.transmitted += transmitted
	}
	return traffic, nil
}
