// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package main

import (
	"context"
	"log/slog"
	"os"
	"time"

	"github.com/snapflowio/common-go/pkg/logging"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/microvm-go/engine"
	"github.com/snapflowio/snapflow/internal/agent/daemon"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/spf13/cobra"
)

const (
	daemonShort        = "Run the private Snapflow service"
	offeredVCPUsFlag   = "offered-vcpus"
	offeredMemoryFlag  = "offered-memory-gib"
	offeredDiskFlag    = "offered-disk-gib"
	maxUnpostedFlag    = "max-unposted-float"
	templateUnusedFlag = "template-max-unused-age"
	builderDiskFlag    = "builder-workspace-gib"
	networkPoolFlag    = "network-pool-size"
	diskHighUsageFlag  = "disk-high-usage-percent"
	diskLowUsageFlag   = "disk-low-usage-percent"
)

func newDaemonCommand() *cobra.Command {
	selection := cli.ProfileFlags{}
	var offeredVCPUs, offeredMemoryGiB, offeredDiskGiB, maxUnpostedFloat, builderWorkspaceGiB int64
	var templateMaxUnusedAge time.Duration
	var networkPoolSize, diskHighUsagePercent, diskLowUsagePercent int
	command := &cobra.Command{
		Use:    text.Daemon,
		Short:  daemonShort,
		Hidden: true,
		Args:   cobra.NoArgs,
	}
	command.RunE = func(*cobra.Command, []string) error {
		configuration, err := selection.Config()
		if err != nil {
			return err
		}
		configuration.Runtime.OfferedVCPUs = offeredVCPUs
		configuration.Runtime.OfferedMemoryGiB = offeredMemoryGiB
		configuration.Runtime.OfferedDiskGiB = offeredDiskGiB
		configuration.Runtime.TemplateMaxUnusedAge = templateMaxUnusedAge
		configuration.Runtime.BuilderWorkspaceGiB = builderWorkspaceGiB
		configuration.Runtime.NetworkPoolSize = networkPoolSize
		configuration.Runtime.DiskHighUsagePercent = diskHighUsagePercent
		configuration.Runtime.DiskLowUsagePercent = diskLowUsagePercent
		if err := configuration.Validate(); err != nil {
			return cli.Fail(cli.ExitConfigurationError, err, "")
		}
		configuration.Settlement.MaxUnpostedFloat = maxUnpostedFloat
		if err := configuration.Settlement.Validate(); err != nil {
			return cli.Fail(cli.ExitConfigurationError, err, "")
		}
		installLogger(configuration.Log.Level)
		code, err := hostservice.Run(command.Context(), func(ctx context.Context, notifications hostservice.Notifications) int {
			return daemon.ExitCode(daemon.New(configuration, version, notifications).Run(ctx))
		})
		if err != nil {
			return cli.Fail(cli.ExitRuntimeError, err, "")
		}
		return cli.ExitWith(code)
	}
	selection.Register(command)
	command.Flags().Int64Var(&offeredVCPUs, offeredVCPUsFlag, microvm.AllAdmittable, text.FlagOfferedVCPUs)
	command.Flags().Int64Var(&offeredMemoryGiB, offeredMemoryFlag, microvm.AllAdmittable, text.FlagOfferedMemory)
	command.Flags().Int64Var(&offeredDiskGiB, offeredDiskFlag, microvm.AllAdmittable, text.FlagOfferedDisk)
	command.Flags().Int64Var(&maxUnpostedFloat, maxUnpostedFlag, config.DefaultMaxUnpostedFloat, text.FlagMaxUnposted)
	command.Flags().DurationVar(&templateMaxUnusedAge, templateUnusedFlag, config.DefaultTemplateMaxUnusedAge, text.FlagTemplateUnused)
	command.Flags().Int64Var(&builderWorkspaceGiB, builderDiskFlag, config.DefaultBuilderWorkspaceGiB, text.FlagBuilderDisk)
	command.Flags().IntVar(&networkPoolSize, networkPoolFlag, config.DefaultNetworkPoolSize, text.FlagNetworkPool)
	command.Flags().IntVar(&diskHighUsagePercent, diskHighUsageFlag, engine.DefaultDiskHighUsagePercent, text.FlagDiskHighUsage)
	command.Flags().IntVar(&diskLowUsagePercent, diskLowUsageFlag, engine.DefaultDiskLowUsagePercent, text.FlagDiskLowUsage)
	return command
}

func installLogger(level slog.Level) {
	handler, err := hostservice.LogHandler(level)
	if handler == nil {
		logger := logging.SetDefault(logging.Options{Writer: os.Stdout, Level: level})
		if err != nil {
			logger.Warn("Logging in the console format", "error", err)
		}
		return
	}
	slog.SetDefault(slog.New(handler))
}
