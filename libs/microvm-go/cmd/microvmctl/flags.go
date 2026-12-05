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
)

const (
	envImage                   = "MICROVMCTL_IMAGE"
	developmentRelease         = "/opt/snapflow-development/current"
	snapflowdStatePrefix       = "/var/lib/snapflow"
	defaultCPUs          int64 = 1
	defaultMemoryGiB     int64 = 1
	defaultStorageGiB    int64 = 4
	defaultOSUser              = "root"
)

type commonFlags struct {
	dataDir string
}

type sessionFlags struct {
	commonFlags
	release string
}

type instanceFlags struct {
	sessionFlags
	image      string
	osUser     string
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
}

func (common *commonFlags) absoluteDataDir() (string, error) {
	if strings.TrimSpace(common.dataDir) == "" {
		return "", fmt.Errorf("%w: --data-dir is required", errUsage)
	}
	dataDir, err := filepath.Abs(strings.TrimSpace(common.dataDir))
	if err != nil {
		return "", fmt.Errorf("resolve the data directory: %w", err)
	}
	if strings.HasPrefix(dataDir, snapflowdStatePrefix) {
		return "", fmt.Errorf("refusing %s: snapflowd owns data under %s", dataDir, snapflowdStatePrefix)
	}
	return dataDir, nil
}

func (session *sessionFlags) register(flags *flag.FlagSet) {
	session.commonFlags.register(flags)
	flags.StringVar(&session.release, "release", developmentRelease, "Snapflow release that provides Cloud Hypervisor, the kernel and the initrd")
}

func (instance *instanceFlags) register(flags *flag.FlagSet) {
	instance.sessionFlags.register(flags)
	flags.StringVar(&instance.image, "image", os.Getenv(envImage), "OCI image the instance boots")
	flags.StringVar(&instance.osUser, "user", defaultOSUser, "guest OS user of the workload")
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
