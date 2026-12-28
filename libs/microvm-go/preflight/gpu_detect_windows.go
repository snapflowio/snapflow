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

package preflight

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os/exec"
	"strconv"
	"strings"
	"time"

	"github.com/snapflowio/microvm-go"
)

const (
	nvidiaSMI          = "nvidia-smi"
	gpuQueryOption     = "--query-gpu="
	gpuInventoryFields = "uuid,pci.bus_id,name,memory.total"
	gpuQueryFormat     = "--format=csv,noheader,nounits"
	gpuQueryColumns    = 4
	decimalBase        = 10
	memoryBits         = 64
	pciDomainLength    = 4
	gpuQueryTimeout    = 20 * time.Second
	gpuQueryAttempts   = 6
	gpuQueryRetryDelay = 5 * time.Second
)

func GPUUsage(ctx context.Context) (map[string]int, error) {
	output, err := queryGPUs(ctx, "pci.bus_id,utilization.gpu")
	if err != nil {
		return nil, fmt.Errorf("read the GPU usage: %w: %s", err, commandStderr(err))
	}
	usage := make(map[string]int)
	for line := range strings.Lines(string(output)) {
		address, percent, found := strings.Cut(strings.TrimSpace(line), ",")
		if !found {
			continue
		}
		if value, err := strconv.Atoi(strings.TrimSpace(percent)); err == nil {
			usage[normalizePCIBusID(address)] = value
		}
	}
	return usage, nil
}

func DetectGPUs(ctx context.Context, logger *slog.Logger) ([]microvm.GPU, error) {
	logger = loggerOrDiscard(logger)
	output, err := queryGPUs(ctx, gpuInventoryFields)
	for attempt := 1; err != nil && attempt < gpuQueryAttempts && driverStarting(); attempt++ {
		logger.Info("the NVIDIA driver does not answer yet", "attempt", attempt, "error", err, "stderr", commandStderr(err))
		select {
		case <-ctx.Done():
			return nil, context.Cause(ctx)
		case <-time.After(gpuQueryRetryDelay):
		}
		output, err = queryGPUs(ctx, gpuInventoryFields)
	}
	if errors.Is(err, exec.ErrNotFound) {
		logger.Info("nvidia-smi is not installed; this machine offers no NVIDIA GPUs")
		return nil, nil
	}
	if err != nil {
		logger.Warn("nvidia-smi failed; this machine offers no GPUs until snapflowd restarts",
			"error", err, "stderr", commandStderr(err))
		return nil, nil
	}

	var devices []microvm.GPU
	for line := range strings.Lines(strings.TrimSpace(string(output))) {
		device, err := parseGPURow(line)
		if err != nil {
			return nil, err
		}
		devices = append(devices, device)
	}
	return devices, nil
}

func queryGPUs(ctx context.Context, fields string) ([]byte, error) {
	queryCtx, cancel := context.WithTimeout(ctx, gpuQueryTimeout)
	defer cancel()
	return exec.CommandContext(queryCtx, nvidiaSMI, gpuQueryOption+fields, gpuQueryFormat).Output()
}

func commandStderr(err error) string {
	var exitErr *exec.ExitError
	if errors.As(err, &exitErr) {
		return strings.TrimSpace(string(exitErr.Stderr))
	}
	return ""
}

func parseGPURow(line string) (microvm.GPU, error) {
	columns := strings.Split(line, ",")
	if len(columns) != gpuQueryColumns {
		return microvm.GPU{}, fmt.Errorf("nvidia-smi described a GPU with %d of %d fields", len(columns), gpuQueryColumns)
	}
	for index, column := range columns {
		columns[index] = strings.TrimSpace(column)
	}
	memoryMiB, err := strconv.ParseInt(columns[3], decimalBase, memoryBits)
	if err != nil {
		return microvm.GPU{}, fmt.Errorf("read the memory size of GPU %s: %w", columns[1], err)
	}
	return microvm.GPU{UUID: columns[0], PCIAddress: normalizePCIBusID(columns[1]), Name: columns[2], MemoryMiB: memoryMiB}, nil
}

func normalizePCIBusID(value string) string {
	value = strings.ToLower(strings.TrimSpace(value))
	domain, address, found := strings.Cut(value, ":")
	if !found {
		return value
	}
	if len(domain) > pciDomainLength {
		domain = domain[len(domain)-pciDomainLength:]
	}
	return domain + ":" + address
}
