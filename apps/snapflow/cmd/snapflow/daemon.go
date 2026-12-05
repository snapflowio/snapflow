// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package main

import (
	"log/slog"
	"os"
	"time"

	"github.com/snapflowio/common-go/pkg/logging"
	"github.com/snapflowio/snapflow/internal/agent/daemon"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/systemd"
	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/snapflowio/snapflow/internal/workloads/runtime/microvm"
	"github.com/spf13/cobra"
)

const (
	daemonShort        = "Run the private Snapflow service"
	offeredVCPUsFlag   = "offered-vcpus"
	offeredMemoryFlag  = "offered-memory-gib"
	offeredDiskFlag    = "offered-disk-gib"
	maxUnclaimedFlag   = "max-unclaimed-float"
	templateUnusedFlag = "template-max-unused-age"
	templatePoolFlag   = "template-pool-size"
	builderDiskFlag    = "builder-workspace-gib"
	networkPoolFlag    = "network-pool-size"
)

func newDaemonCommand() *cobra.Command {
	selection := cli.ProfileFlags{}
	var offeredVCPUs, offeredMemoryGiB, offeredDiskGiB, maxUnclaimedFloat, builderWorkspaceGiB int64
	var templateMaxUnusedAge time.Duration
	var templatePoolSize, networkPoolSize int
	command := &cobra.Command{
		Use:    text.Daemon,
		Short:  daemonShort,
		Hidden: true,
		Args:   cobra.NoArgs,
	}
	command.RunE = func(*cobra.Command, []string) error {
		if err := cli.BindEnvironment(command, os.LookupEnv); err != nil {
			return err
		}
		configuration, err := selection.Config()
		if err != nil {
			return err
		}
		configuration.Runtime.OfferedVCPUs = offeredVCPUs
		configuration.Runtime.OfferedMemoryGiB = offeredMemoryGiB
		configuration.Runtime.OfferedDiskGiB = offeredDiskGiB
		configuration.Runtime.TemplateMaxUnusedAge = templateMaxUnusedAge
		configuration.Runtime.TemplatePoolSize = templatePoolSize
		configuration.Runtime.BuilderWorkspaceGiB = builderWorkspaceGiB
		configuration.Runtime.NetworkPoolSize = networkPoolSize
		if err := configuration.Validate(); err != nil {
			return cli.Fail(cli.ExitConfigurationError, err, "")
		}
		configuration.Settlement.MaxUnclaimedFloat = maxUnclaimedFloat
		if err := configuration.Settlement.Validate(); err != nil {
			return cli.Fail(cli.ExitConfigurationError, err, "")
		}
		installLogger(configuration.Log.Level)
		return cli.ExitWith(daemon.ExitCode(daemon.New(configuration, version).Run(command.Context())))
	}
	selection.Register(command)
	command.Flags().Int64Var(&offeredVCPUs, offeredVCPUsFlag, microvm.AllAdmittable, text.FlagOfferedVCPUs)
	command.Flags().Int64Var(&offeredMemoryGiB, offeredMemoryFlag, microvm.AllAdmittable, text.FlagOfferedMemory)
	command.Flags().Int64Var(&offeredDiskGiB, offeredDiskFlag, microvm.AllAdmittable, text.FlagOfferedDisk)
	command.Flags().Int64Var(&maxUnclaimedFloat, maxUnclaimedFlag, config.DefaultMaxUnclaimedFloat, text.FlagMaxUnclaimed)
	command.Flags().DurationVar(&templateMaxUnusedAge, templateUnusedFlag, config.DefaultTemplateMaxUnusedAge, text.FlagTemplateUnused)
	command.Flags().IntVar(&templatePoolSize, templatePoolFlag, config.DefaultTemplatePoolSize, text.FlagTemplatePool)
	command.Flags().Int64Var(&builderWorkspaceGiB, builderDiskFlag, config.DefaultBuilderWorkspaceGiB, text.FlagBuilderDisk)
	command.Flags().IntVar(&networkPoolSize, networkPoolFlag, config.DefaultNetworkPoolSize, text.FlagNetworkPool)
	return command
}

func installLogger(level slog.Level) {
	journaled, err := systemd.StdoutIsJournal()
	if !journaled {
		logger := logging.SetDefault(logging.Options{Writer: os.Stdout, Level: level})
		if err != nil {
			logger.Warn("Logging in the console format", "error", err)
		}
		return
	}
	slog.SetDefault(slog.New(systemd.NewJournalHandler(os.Stdout, level)))
}
