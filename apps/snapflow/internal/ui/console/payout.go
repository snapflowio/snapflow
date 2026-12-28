// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package console

import (
	"context"
	"fmt"
	"strings"

	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/snapflowio/snapflow/internal/ui/console/local"
	"github.com/snapflowio/snapflow/internal/ui/console/view"
	"github.com/spf13/cobra"
)

type confirmOptions struct {
	profile cli.ProfileFlags
	yes     bool
	json    bool
}

func newPayoutCommand(application *App) *cobra.Command {
	help := text.HelpPayout()
	command := &cobra.Command{Use: help.Use, Short: help.Short, Long: help.Long, Args: cobra.NoArgs}
	command.AddCommand(
		newPayoutAcceptCommand(application),
		newPayoutContractCommand(application),
		newPayoutExportCommand(application),
	)
	return command
}

func requireArguments(command *cobra.Command, arguments []string) error {
	_, expected, _ := strings.Cut(command.Use, " ")
	if len(arguments) == len(strings.Fields(expected)) {
		return nil
	}
	return fmt.Errorf("expected `%s %s`", command.CommandPath(), expected)
}

func newPayoutAcceptCommand(application *App) *cobra.Command {
	options := confirmOptions{}
	help := text.HelpPayoutAccept()
	command := &cobra.Command{
		Use: help.Use, Short: help.Short, Long: help.Long, Example: help.Example, Args: requireArguments,
	}
	var address string
	run := application.action(command, func(console *cli.Console) error {
		return runPayoutAccept(command.Context(), console, options, address)
	})
	command.RunE = func(command *cobra.Command, arguments []string) error {
		address = arguments[0]
		return run(command, arguments)
	}
	options.register(command)
	return command
}

func (options *confirmOptions) register(command *cobra.Command) {
	options.profile.Register(command)
	command.Flags().BoolVarP(&options.yes, yesFlag, "y", false, text.FlagYes)
	command.Flags().BoolVar(&options.json, jsonFlag, false, text.FlagJSON)
}

func runPayoutAccept(ctx context.Context, console *cli.Console, options confirmOptions, value string) error {
	address, err := state.ParsePayoutAddress(value)
	if err != nil {
		return cli.ConfigurationFailure(err)
	}
	configuration, err := options.profile.Config()
	if err != nil {
		return err
	}
	if err := confirm(console, options.yes, text.PayoutAcceptConfirm(address.Hex())); err != nil {
		return err
	}
	result, err := local.AcceptPayoutAddress(ctx, configuration, address)
	if err != nil {
		return err
	}
	if options.json {
		return writeJSON(console.Out, result)
	}
	if _, err := fmt.Fprintln(console.Out, view.Success(text.PayoutAccepted(result.Pinned))); err != nil {
		return fmt.Errorf("pinned payout wallet %s, but could not print the confirmation: %w", result.Pinned, err)
	}
	return nil
}

func newPayoutExportCommand(application *App) *cobra.Command {
	profile := cli.ProfileFlags{}
	help := text.HelpPayoutExport()
	command := &cobra.Command{
		Use: help.Use, Short: help.Short, Long: help.Long, Example: help.Example, Args: cobra.NoArgs,
	}
	command.RunE = application.action(command, func(console *cli.Console) error {
		return runPayoutExport(command.Context(), console, profile)
	})
	profile.Register(command)
	return command
}

func runPayoutExport(ctx context.Context, console *cli.Console, profile cli.ProfileFlags) error {
	configuration, err := profile.Config()
	if err != nil {
		return err
	}
	calls, err := local.ExportPayout(ctx, configuration)
	if err != nil {
		return err
	}
	return writeJSON(console.Out, calls)
}

func newPayoutContractCommand(application *App) *cobra.Command {
	options := confirmOptions{}
	help := text.HelpPayoutContract()
	command := &cobra.Command{
		Use: help.Use, Short: help.Short, Long: help.Long, Example: help.Example, Args: requireArguments,
	}
	var chainID, contract string
	run := application.action(command, func(console *cli.Console) error {
		return runPayoutContract(command.Context(), console, options, chainID, contract)
	})
	command.RunE = func(command *cobra.Command, arguments []string) error {
		chainID, contract = arguments[0], arguments[1]
		return run(command, arguments)
	}
	options.register(command)
	return command
}

func runPayoutContract(ctx context.Context, console *cli.Console, options confirmOptions, chainID, contract string) error {
	domain, err := state.ParsePayoutsDomain(chainID, contract)
	if err != nil {
		return cli.ConfigurationFailure(err)
	}
	configuration, err := options.profile.Config()
	if err != nil {
		return err
	}
	address := domain.VerifyingContract.Hex()
	if err := confirm(console, options.yes, text.PayoutsContractConfirm(domain.ChainID, address)); err != nil {
		return err
	}
	result, err := local.AcceptPayoutsContract(ctx, configuration, domain)
	if err != nil {
		return err
	}
	if options.json {
		return writeJSON(console.Out, result)
	}
	if _, err := fmt.Fprintln(console.Out, view.Success(text.PayoutsContractAccepted(domain.ChainID, address))); err != nil {
		return fmt.Errorf("pinned payouts contract %s on chain %d, but could not print the confirmation: %w",
			address, domain.ChainID, err)
	}
	return nil
}
