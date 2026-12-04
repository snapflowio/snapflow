// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

//go:build linux

package suite

import (
	"errors"
	"fmt"
	"net/http"
	"os"
	"runtime"
	"runtime/debug"
	"time"

	"github.com/shirou/gopsutil/v4/disk"
	"github.com/shirou/gopsutil/v4/mem"
	machinev1alpha1 "github.com/snapflowio/snapflow/libs/machine-proto/gen/go/machine/v1alpha1"
)

const (
	defaultSpeedtestStreams = 8
	defaultSpeedtestTime    = 15 * time.Second
	defaultGPUHelper        = "gpu-gemm"
	memoryReserveBytes      = 128 * mebibyte
	diskReserveBytes        = gibibyte
	diskWorkingSetBytes     = 4 * gibibyte
	vramReserveBytes        = gibibyte
	systemRoot              = "/"
)

func DefaultPlan(profile machinev1alpha1.BenchmarkProfile, diskDirectory string) (Plan, error) {
	timing, err := timingFor(profile)
	if err != nil {
		return Plan{}, err
	}
	memory, err := availableMemory()
	if err != nil {
		return Plan{}, err
	}
	disk, err := availableDisk(diskDirectory)
	if err != nil {
		return Plan{}, err
	}
	if memory <= memoryReserveBytes || disk <= diskReserveBytes {
		return Plan{}, errors.New("the guest has too little free memory or disk to benchmark")
	}
	return Plan{
		CPUThreads:        runtime.NumCPU(),
		CPU:               timing.cpu,
		MemoryBytes:       memory - memoryReserveBytes,
		MemoryTouchPasses: timing.touchPasses,
		DiskDirectory:     diskDirectory,
		DiskBytes:         min(disk-diskReserveBytes, diskWorkingSetBytes),
		DiskTiming:        timing.disk,
		SpeedtestStreams:  defaultSpeedtestStreams,
		SpeedtestDuration: defaultSpeedtestTime,
		HTTPClient:        separateConnectionClient(),
		GPU: GPUConfig{
			System: os.DirFS(systemRoot), Helper: defaultGPUHelper, VRAMReserveBytes: vramReserveBytes,
			GEMMDimension: GEMMDimension, GEMM: timing.gemm,
		},
	}, nil
}

func memoryBudget(limit uint64) (uint64, error) {
	debug.FreeOSMemory()
	available, err := availableMemory()
	if err != nil {
		return 0, err
	}
	if available <= memoryReserveBytes {
		return 0, errors.New("the guest has too little free memory to benchmark")
	}
	return min(limit, available-memoryReserveBytes), nil
}

func availableMemory() (uint64, error) {
	stats, err := mem.VirtualMemory()
	if err != nil {
		return 0, fmt.Errorf("inspect available memory: %w", err)
	}
	return stats.Available, nil
}

func availableDisk(directory string) (uint64, error) {
	usage, err := disk.Usage(directory)
	if err != nil {
		return 0, fmt.Errorf("inspect free disk space in %s: %w", directory, err)
	}
	return usage.Free, nil
}

func separateConnectionClient() *http.Client {
	protocols := new(http.Protocols)
	protocols.SetHTTP1(true)
	return &http.Client{Transport: &http.Transport{Protocols: protocols}}
}
