// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package console

import (
	"os"

	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/spf13/cobra"
)

func newRootCommand(application *App) *cobra.Command {
	help := text.HelpRoot()
	root := &cobra.Command{
		Use:           help.Use,
		Short:         help.Short,
		Long:          help.Long,
		Version:       application.cfg.Version,
		Args:          cobra.NoArgs,
		SilenceErrors: true,
		SilenceUsage:  true,
	}
	root.RunE = func(*cobra.Command, []string) error { return root.Help() }
	root.PersistentPreRunE = func(command *cobra.Command, _ []string) error {
		if command == root {
			return nil
		}
		if err := cli.BindEnvironment(command, os.LookupEnv); err != nil {
			return cli.Fail(cli.ExitConfigurationError, err, text.HelpHint(command.CommandPath()))
		}
		return nil
	}
	root.SetIn(application.cfg.In)
	root.SetOut(application.cfg.Out)
	root.SetErr(application.cfg.Err)
	root.SetFlagErrorFunc(func(failed *cobra.Command, err error) error {
		return cli.Fail(cli.ExitConfigurationError, err, text.HelpHint(failed.CommandPath()))
	})
	showHelp := root.HelpFunc()
	root.SetHelpFunc(func(command *cobra.Command, arguments []string) {
		application.banner(command)
		showHelp(command, arguments)
	})
	root.CompletionOptions.DisableDefaultCmd = true
	root.AddCommand(
		newEnrollCommand(application),
		newStatusCommand(application),
		newDoctorCommand(application),
		newUninstallCommand(application),
		newUpdateCommand(application),
		newReleaseCommand(application),
		newPayoutCommand(application),
		newGPUCommand(application),
	)
	root.AddCommand(platformCommands(application)...)
	root.AddCommand(application.cfg.Commands...)
	return root
}
