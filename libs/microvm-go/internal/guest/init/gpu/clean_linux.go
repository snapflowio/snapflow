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

package gpu

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/microvm-go/internal/fs/fsmaintenance"
	"github.com/snapflowio/microvm-go/internal/guest/config"
	"github.com/snapflowio/microvm-go/internal/guest/init/mounts"
)

const (
	gpuRuntimeDirectory  = "runtime"
	gpuProgramLoader     = gpuRuntimeDirectory + "/ld-linux-x86-64.so.2"
	gpuLibraryPathOption = "--library-path"
	gpuCleanToolPath     = "bin/gpu-clean"
	gpuIdentityQuery     = "--query-gpu=uuid,name,memory.total,vbios_version,inforom.img"
	gpuIdentityFormat    = "--format=csv,noheader,nounits"
	gpuIdentityFields    = 5
	decimalBase          = 10
	memorySizeBits       = 64
)

func Clean(ctx context.Context, platform guestconfig.Platform, cfg *guestconfig.Boot) fsmaintenance.Result {
	report, err := cleanAttachedGPU(ctx, platform, cfg)
	if err != nil {
		return fsmaintenance.Result{Error: err.Error()}
	}
	return fsmaintenance.Result{GPU: report}
}

func cleanAttachedGPU(ctx context.Context, platform guestconfig.Platform, cfg *guestconfig.Boot) (report fsmaintenance.GPUReport, returnErr error) {
	if err := mounts.MountPlatformBundles(ctx, platform, cfg); err != nil {
		return report, err
	}
	gpu, err := Prepare(ctx, platform, cfg.GPUConnection)
	if err != nil {
		return report, err
	}
	defer func() { returnErr = errors.Join(returnErr, gpu.Release(ctx)) }()
	identity, err := runGPUProgram(ctx, gpuToolPath, gpuIdentityQuery, gpuIdentityFormat)
	if err != nil {
		return report, err
	}
	cleaned, err := runGPUProgram(ctx, gpuCleanToolPath)
	if err != nil {
		return report, err
	}
	if err := json.Unmarshal(cleaned, &report); err != nil {
		return report, fmt.Errorf("decode the GPU cleaning report: %w", err)
	}
	report.GPUIdentity, err = parseGPUIdentity(string(identity))
	return report, err
}

func parseGPUIdentity(row string) (fsmaintenance.GPUIdentity, error) {
	fields := strings.Split(row, ",")
	if len(fields) != gpuIdentityFields {
		return fsmaintenance.GPUIdentity{}, fmt.Errorf("the driver described the GPU with %d of %d fields", len(fields), gpuIdentityFields)
	}
	for index, field := range fields {
		fields[index] = strings.TrimSpace(field)
	}
	memoryMiB, err := strconv.ParseInt(fields[2], decimalBase, memorySizeBits)
	if err != nil {
		return fsmaintenance.GPUIdentity{}, fmt.Errorf("read the memory size of the GPU: %w", err)
	}
	return fsmaintenance.GPUIdentity{UUID: fields[0], Name: fields[1], MemoryMiB: memoryMiB, VBIOS: fields[3], InfoROM: fields[4]}, nil
}

func runGPUProgram(ctx context.Context, program string, arguments ...string) ([]byte, error) {
	libraries := strings.Join([]string{
		filepath.Join(guest.GPUDriverMountPath, gpuRuntimeDirectory),
		filepath.Join(guest.GPUDriverMountPath, gpuLibraryDirectory),
	}, string(filepath.ListSeparator))
	command := exec.CommandContext(ctx, filepath.Join(guest.GPUDriverMountPath, gpuProgramLoader),
		append([]string{gpuLibraryPathOption, libraries, filepath.Join(guest.GPUDriverMountPath, program)}, arguments...)...)
	output, err := command.Output()
	if exit, failed := errors.AsType[*exec.ExitError](err); failed {
		return nil, fmt.Errorf("run %s: %w: %s%s", filepath.Base(program), err, output, exit.Stderr)
	}
	if err != nil {
		return nil, fmt.Errorf("run %s: %w", filepath.Base(program), err)
	}
	return output, nil
}
