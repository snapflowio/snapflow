// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package telemetry

import (
	"errors"
	"fmt"
	"maps"
	"sync"
	"time"

	"github.com/prometheus/procfs"
)

const loadDecayCurrentWeight = 0.25

type hostCounters struct {
	observedAt time.Time
	cpuTotal   float64
	cpuIdle    float64
	network    networkCounters
}

type HostSampler struct {
	mu                sync.Mutex
	proc              procfs.FS
	networkInterfaces map[string]struct{}
	previous          hostCounters
	smoothed          HostSample
}

func NewHostSampler() (*HostSampler, error) {
	proc, err := procfs.NewDefaultFS()
	if err != nil {
		return nil, fmt.Errorf("open procfs: %w", err)
	}
	networkInterfaces, err := resolveNetworkInterfaces()
	if err != nil {
		return nil, err
	}
	if _, err := readNetwork(proc, networkInterfaces); err != nil {
		return nil, err
	}
	return &HostSampler{proc: proc, networkInterfaces: networkInterfaces}, nil
}

func (sampler *HostSampler) Sample() (HostSample, error) {
	sampler.mu.Lock()
	defer sampler.mu.Unlock()
	networkInterfaces, err := resolveNetworkInterfaces()
	if err != nil {
		return sampler.smoothed, err
	}
	current, memoryUtilization, err := sampler.readHostCounters(networkInterfaces)
	if err != nil {
		return sampler.smoothed, err
	}
	previous := sampler.previous
	sampler.previous = current
	if !maps.Equal(networkInterfaces, sampler.networkInterfaces) {
		sampler.networkInterfaces = networkInterfaces
		previous.network = current.network
	}
	result := HostSample{MemoryUtilization: memoryUtilization}
	if previous.observedAt.IsZero() {
		sampler.smoothed = result
		return result, nil
	}
	elapsed := current.observedAt.Sub(previous.observedAt).Seconds()
	if elapsed <= 0 {
		return sampler.smoothed, errors.New("host metric sample interval is invalid")
	}
	if current.cpuTotal > previous.cpuTotal && current.cpuIdle >= previous.cpuIdle {
		totalDelta := current.cpuTotal - previous.cpuTotal
		idleDelta := current.cpuIdle - previous.cpuIdle
		result.CPUUtilization = float32(1 - idleDelta/totalDelta)
	}
	result.PacketDrops = rate(current.network.drops, previous.network.drops, elapsed)
	result.BytesPerSecondIn = retainLoad(
		sampler.smoothed.BytesPerSecondIn,
		rate(current.network.bytesIn, previous.network.bytesIn, elapsed),
	)
	result.BytesPerSecondOut = retainLoad(
		sampler.smoothed.BytesPerSecondOut,
		rate(current.network.bytesOut, previous.network.bytesOut, elapsed),
	)
	result.PacketsPerSecond = retainLoad(
		sampler.smoothed.PacketsPerSecond,
		rate(current.network.packets, previous.network.packets, elapsed),
	)
	result.CPUUtilization = retainUtilization(
		sampler.smoothed.CPUUtilization,
		result.CPUUtilization,
	)
	result.MemoryUtilization = retainUtilization(
		sampler.smoothed.MemoryUtilization,
		result.MemoryUtilization,
	)
	sampler.smoothed = result
	return result, nil
}

func (sampler *HostSampler) readHostCounters(
	networkInterfaces map[string]struct{},
) (hostCounters, float32, error) {
	stat, err := sampler.proc.Stat()
	if err != nil {
		return hostCounters{}, 0, fmt.Errorf("read host CPU counters: %w", err)
	}
	memoryUtilization, err := readMemoryUtilization(sampler.proc)
	if err != nil {
		return hostCounters{}, 0, err
	}
	network, err := readNetwork(sampler.proc, networkInterfaces)
	if err != nil {
		return hostCounters{}, 0, err
	}
	cpu := stat.CPUTotal
	return hostCounters{
		observedAt: time.Now(),
		cpuTotal:   cpu.User + cpu.Nice + cpu.System + cpu.Idle + cpu.Iowait + cpu.IRQ + cpu.SoftIRQ + cpu.Steal,
		cpuIdle:    cpu.Idle + cpu.Iowait,
		network:    network,
	}, memoryUtilization, nil
}

func readMemoryUtilization(proc procfs.FS) (float32, error) {
	memory, err := proc.Meminfo()
	if err != nil {
		return 0, fmt.Errorf("read host memory counters: %w", err)
	}
	if memory.MemTotalBytes == nil || memory.MemAvailableBytes == nil {
		return 0, errors.New("host memory counters are missing")
	}
	total, available := *memory.MemTotalBytes, *memory.MemAvailableBytes
	if total == 0 || available > total {
		return 0, errors.New("invalid host memory counters")
	}
	return float32(float64(total-available) / float64(total)), nil
}

func rate(current, previous uint64, elapsed float64) int64 {
	if current < previous {
		return 0
	}
	return int64(float64(current-previous) / elapsed)
}

func retainLoad(previous, current int64) int64 {
	if current >= previous {
		return current
	}
	return int64(
		float64(previous)*(1-loadDecayCurrentWeight) +
			float64(current)*loadDecayCurrentWeight,
	)
}

func retainUtilization(previous, current float32) float32 {
	if current >= previous {
		return current
	}
	return previous*(1-loadDecayCurrentWeight) +
		current*loadDecayCurrentWeight
}
