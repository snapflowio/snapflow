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

package main

import (
	"flag"
	"fmt"
	"io"
	"os"
	"path/filepath"
	"strings"

	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
)

const (
	envImage                            = "MICROVMCTL_IMAGE"
	envIsolation                        = "MICROVMCTL_ISOLATION"
	envHypervisor                       = "MICROVMCTL_HYPERVISOR"
	envHypervisorVersion                = "MICROVMCTL_HYPERVISOR_VERSION"
	envKernel                           = "MICROVMCTL_KERNEL"
	envInitrd                           = "MICROVMCTL_INITRD"
	defaultCPUs                   int64 = 1
	defaultMemoryGiB              int64 = 1
	defaultStorageGiB             int64 = 4
	defaultBuilderWorkspaceGiB    int64 = 8
	defaultOSUser                       = "root"
	defaultEntrypoint                   = "sleep infinity"
	workloadContainerName               = "workload"
	snapflowdStateRoot                  = "/var/lib/snapflow"
	snapflowdDevelopmentStateRoot       = "/var/lib/snapflow-development"
)

type commonFlags struct {
	dataDir   string
	isolation string
}

type sessionFlags struct {
	commonFlags
	assets              engine.Assets
	builderWorkspaceGiB int64
	serialConsole       bool
}

type instanceFlags struct {
	sessionFlags
	image      string
	entrypoint string
	osUser     string
	privileged bool
	cpus       int64
	memoryGiB  int64
	storageGiB int64
}

func newFlagSet(name string) *flag.FlagSet {
	flags := flag.NewFlagSet(name, flag.ContinueOnError)
	flags.SetOutput(io.Discard)
	return flags
}

func (common *commonFlags) register(flags *flag.FlagSet) {
	flags.StringVar(&common.dataDir, "data-dir", "", "microVM data directory owned by microvmctl")
	flags.StringVar(&common.isolation, "isolation", os.Getenv(envIsolation), "workload isolation: microvm or gvisor; empty picks the one this machine supports")
}

func (common *commonFlags) absoluteDataDir() (string, error) {
	if strings.TrimSpace(common.dataDir) == "" {
		return "", fmt.Errorf("%w: --data-dir is required", errUsage)
	}
	dataDir, err := filepath.Abs(strings.TrimSpace(common.dataDir))
	if err != nil {
		return "", fmt.Errorf("resolve the data directory: %w", err)
	}
	for _, root := range []string{snapflowdStateRoot, snapflowdDevelopmentStateRoot} {
		if dataDir == root || strings.HasPrefix(dataDir, root+string(filepath.Separator)) {
			return "", fmt.Errorf("refusing %s: snapflowd owns data under %s", dataDir, root)
		}
	}
	return dataDir, nil
}

func (common *commonFlags) selectIsolation(dataDir string) (microvm.Isolation, error) {
	if common.isolation == "" {
		return engine.SelectIsolation(dataDir, true)
	}
	isolation := microvm.Isolation(common.isolation)
	if err := isolation.Validate(); err != nil {
		return "", fmt.Errorf("%w: --isolation: %w", errUsage, err)
	}
	return isolation, nil
}

func (session *sessionFlags) register(flags *flag.FlagSet) {
	session.commonFlags.register(flags)
	flags.StringVar(&session.assets.Hypervisor, "hypervisor", os.Getenv(envHypervisor), "hypervisor binary")
	flags.StringVar(&session.assets.HypervisorVersion, "hypervisor-version", os.Getenv(envHypervisorVersion), "hypervisor version")
	flags.StringVar(&session.assets.Kernel, "kernel", os.Getenv(envKernel), "guest kernel")
	flags.StringVar(&session.assets.Initrd, "initrd", os.Getenv(envInitrd), "guest initrd")
	flags.Int64Var(&session.builderWorkspaceGiB, "builder-workspace-gib", defaultBuilderWorkspaceGiB, "builder VM workspace in GiB")
	flags.BoolVar(&session.serialConsole, "serial-console", false, "attach the guest kernel console to the instance log")
}

func (instance *instanceFlags) register(flags *flag.FlagSet) {
	instance.sessionFlags.register(flags)
	flags.StringVar(&instance.image, "image", os.Getenv(envImage), "OCI image the instance boots")
	flags.StringVar(&instance.entrypoint, "entrypoint", defaultEntrypoint, "workload command; empty keeps the image entrypoint")
	flags.StringVar(&instance.osUser, "user", defaultOSUser, "guest OS user of the workload")
	flags.BoolVar(&instance.privileged, "privileged", false, "run the workload container with the privileged profile")
	flags.Int64Var(&instance.cpus, "cpus", defaultCPUs, "vCPUs")
	flags.Int64Var(&instance.memoryGiB, "memory-gib", defaultMemoryGiB, "memory in GiB")
	flags.Int64Var(&instance.storageGiB, "storage-gib", defaultStorageGiB, "root disk in GiB")
}

func (instance *instanceFlags) validate() error {
	if strings.TrimSpace(instance.image) == "" {
		return fmt.Errorf("%w: an image is required (--image or %s)", errUsage, envImage)
	}
	return nil
}
