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
	"slices"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/internal/gpu"
)

const (
	gpuQueryColumns      = 8
	mebibytesPerGibibyte = 1024
	pciDomainLength      = 4
)

func DetectGPUs(ctx context.Context, logger *slog.Logger) microvm.GPUInventory {
	logger = loggerOrDiscard(logger)
	cmd := exec.CommandContext(
		ctx,
		"nvidia-smi",
		"--query-gpu=index,uuid,pci.bus_id,name,memory.total,driver_version,pci.sub_device_id,compute_cap",
		"--format=csv,noheader,nounits",
	)
	output, err := cmd.Output()
	if errors.Is(err, exec.ErrNotFound) {
		logger.Info("nvidia-smi is not installed; this machine offers no NVIDIA GPUs")
		return microvm.GPUInventory{}
	}
	if err != nil {
		logger.Warn("nvidia-smi failed; this machine offers no GPUs until snapflowd restarts",
			"error", err, "stderr", commandStderr(err))
		return microvm.GPUInventory{}
	}

	devices := make([]microvm.GPU, 0)
	for _, line := range strings.Split(string(output), "\n") {
		device, err := parseGPURow(line)
		if err != nil {
			logger.Debug("skipping unparseable GPU row", "row", line, "error", err)
			continue
		}
		name := normalizeGPUName(device.Name)
		if name == "" {
			continue
		}
		device.Name = name
		device.Vendor, device.Model = splitGPUVendorModel(name)
		devices = append(devices, device)
	}
	return summarizeGPUs(devices)
}

func commandStderr(err error) string {
	var exitErr *exec.ExitError
	if errors.As(err, &exitErr) {
		return strings.TrimSpace(string(exitErr.Stderr))
	}
	return ""
}

func summarizeGPUs(devices []microvm.GPU) microvm.GPUInventory {
	if len(devices) == 0 {
		return microvm.GPUInventory{}
	}
	uniqueNames := make([]string, 0, len(devices))
	for _, device := range devices {
		if !slices.Contains(uniqueNames, device.Name) {
			uniqueNames = append(uniqueNames, device.Name)
		}
	}

	gpuType := uniqueNames[0]
	if len(uniqueNames) > 1 {
		gpuType = strings.Join(uniqueNames, ", ")
	}

	var totalVramGiB float64
	for _, device := range devices {
		totalVramGiB += device.VramGiB
	}

	return microvm.GPUInventory{
		Count:        len(devices),
		Type:         gpuType,
		Devices:      devices,
		TotalVramGiB: totalVramGiB,
	}
}

func parseGPURow(line string) (microvm.GPU, error) {
	line = strings.TrimSpace(line)
	if line == "" {
		return microvm.GPU{}, fmt.Errorf("empty GPU row")
	}

	parts := strings.Split(line, ",")
	if len(parts) < gpuQueryColumns {
		return microvm.GPU{}, fmt.Errorf("expected %d columns, got %d", gpuQueryColumns, len(parts))
	}

	index, err := strconv.Atoi(strings.TrimSpace(parts[0]))
	if err != nil {
		return microvm.GPU{}, fmt.Errorf("parse GPU index: %w", err)
	}

	memoryMiB, err := strconv.ParseFloat(strings.TrimSpace(parts[4]), 64)
	if err != nil {
		memoryMiB = 0
	}

	address := normalizePCIBusID(parts[2])
	return microvm.GPU{
		Index:             index,
		UUID:              strings.TrimSpace(parts[1]),
		PCIAddress:        address,
		IOMMUGroup:        gpu.IOMMUGroup(address),
		Name:              strings.TrimSpace(parts[3]),
		VramGiB:           memoryMiB / mebibytesPerGibibyte,
		DriverVersion:     strings.TrimSpace(parts[5]),
		PCISubsystemID:    strings.TrimSpace(parts[6]),
		ComputeCapability: strings.TrimSpace(parts[7]),
	}, nil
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

func normalizeGPUName(value string) string {
	return strings.Join(strings.Fields(strings.TrimSpace(value)), " ")
}

func splitGPUVendorModel(name string) (string, string) {
	fields := strings.Fields(name)
	if len(fields) == 0 {
		return "", ""
	}

	switch strings.ToLower(fields[0]) {
	case "nvidia", "amd", "intel":
		return fields[0], strings.Join(fields[1:], " ")
	default:
		return "", name
	}
}
