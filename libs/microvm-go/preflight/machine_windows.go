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

package preflight

import (
	"context"
	"errors"
	"fmt"
	"os"
	"time"

	"github.com/snapflowio/common-go/pkg/trustedpath"
	"github.com/snapflowio/microvm-go/internal/network/nethost"
	"github.com/snapflowio/microvm-go/internal/vmm/backends/hcs"
	"github.com/snapflowio/microvm-go/internal/winversion"
)

const (
	networkProbePattern     = "snapflow-network-"
	networkProbeStopTimeout = 10 * time.Second
)

const (
	buildRemediation  = "update to Windows 11 or later through Windows Update"
	hyperVRemediation = "enable hardware virtualization (Intel VT-x or AMD-V) in the firmware, turn on the Windows feature " +
		"Virtual Machine Platform, restart Windows, and run doctor from an elevated terminal; on a virtual machine, turn on nested virtualization at the provider " +
		"or hypervisor, or install Linux on the server, where Snapflow can run gVisor containers with weaker isolation"
	privateDataRemediation = "run Snapflow as the LocalSystem service; if the folder was created by another account, " +
		"remove it so Snapflow can create it again"
	networkRemediation = "run doctor from an elevated terminal; a workload never starts without the confined Snapflow network process"

	buildDetail       = "Windows 11 or later, the first release whose Host Compute Service runs Snapflow's virtual machines"
	hyperVDetail      = "Virtual Machine Platform is on and the Host Compute Service accepts virtual machines from this account"
	privateDataDetail = "only SYSTEM and Administrators can open the workload data folder, and it does not inherit access from its parent"
	networkDetail     = "every workload connection passes the Snapflow network process, which runs as a restricted low-integrity " +
		"account without privileges inside a job with process, memory and interface limits"
)

var errDataDirRequired = errors.New("the workload data folder is not configured")

func (report *Report) checkMachine(ctx context.Context, config Config) {
	report.applyRequirements(machineRequirements(ctx, config))
	report.HypervisorAvailable = report.met(RequirementWindowsBuild) && report.met(RequirementHyperV)
	report.SnapshotAvailable = report.passes(CheckSnapshots(report.DataDir))
	report.TemplateAvailable = report.passes(CheckTemplateClones(report.DataDir))
}

func machineRequirements(ctx context.Context, config Config) []Requirement {
	return evaluate([]requirementCheck{
		{check: RequirementWindowsBuild, required: true, detail: buildDetail, remediation: buildRemediation, run: hcs.CheckBuild},
		{check: RequirementHyperV, required: true, detail: hyperVDetail, remediation: hyperVRemediation, run: CheckHypervisor},
		{
			check: RequirementPrivateData, required: true, detail: privateDataDetail, remediation: privateDataRemediation,
			run: func() error { return CheckPrivateData(config.DataDir) },
		},
		{
			check: RequirementNetworkProcess, required: true, detail: networkDetail, remediation: networkRemediation,
			run: func() error { return CheckNetworkPolicy(ctx) },
		},
	})
}

func CheckHypervisor() error {
	return hcs.CheckPlatform()
}

func CheckPrivateData(dataDir string) error {
	if dataDir == "" {
		return errDataDirRequired
	}
	if err := trustedpath.Create(dataDir, dataDirMode); err != nil {
		return fmt.Errorf("create the workload data folder: %w", err)
	}
	return trustedpath.VerifyPrivate(dataDir)
}

func CheckNetworkPolicy(ctx context.Context) (returnErr error) {
	directory, err := os.MkdirTemp("", networkProbePattern)
	if err != nil {
		return fmt.Errorf("create the sandbox networking probe directory: %w", err)
	}
	defer func() { returnErr = errors.Join(returnErr, os.RemoveAll(directory)) }()
	process, err := nethost.Start(ctx, directory)
	if err != nil {
		return fmt.Errorf("start the sandbox network process: %w", err)
	}
	stopCtx, cancel := context.WithTimeout(context.WithoutCancel(ctx), networkProbeStopTimeout)
	defer cancel()
	return process.Stop(stopCtx)
}

func CheckSnapshots(string) error {
	return unsupported("microVM snapshots")
}

func CheckTemplateClones(string) error {
	return unsupported("prepared templates")
}

func CheckTransparentHugePages() error {
	return unsupported("transparent huge pages")
}

func KernelRelease() (string, error) {
	version, err := winversion.Read()
	if err != nil {
		return "", err
	}
	return version.String(), nil
}

func unsupported(feature string) error {
	return fmt.Errorf("%s: not available on Windows: %w", feature, errors.ErrUnsupported)
}
