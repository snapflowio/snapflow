// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package console

import (
	"context"
	"errors"
	"fmt"

	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/snapflowio/snapflow/internal/ui/console/local"
	"github.com/snapflowio/snapflow/internal/ui/console/view"
	"github.com/spf13/cobra"
)

const (
	escrowChainIDArgument = iota
	escrowContractArgument
	escrowAcceptArguments
)

type escrowAcceptOptions struct {
	profile cli.ProfileFlags
	yes     bool
	json    bool
	discard bool
}

func newEscrowCommand(application *App) *cobra.Command {
	help := text.HelpEscrow()
	command := &cobra.Command{Use: help.Use, Short: help.Short, Long: help.Long, Args: cobra.NoArgs}
	command.AddCommand(newEscrowAcceptCommand(application))
	return command
}

func newEscrowAcceptCommand(application *App) *cobra.Command {
	options := escrowAcceptOptions{}
	help := text.HelpEscrowAccept()
	command := &cobra.Command{
		Use: help.Use, Short: help.Short, Long: help.Long, Example: help.Example, Args: cobra.ExactArgs(escrowAcceptArguments),
	}
	var arguments []string
	run := application.action(command, func(console *cli.Console) error {
		return runEscrowAccept(command.Context(), console, options, arguments[escrowChainIDArgument], arguments[escrowContractArgument])
	})
	command.RunE = func(command *cobra.Command, given []string) error {
		arguments = given
		return run(command, given)
	}
	options.profile.Register(command)
	command.Flags().BoolVarP(&options.yes, yesFlag, "y", false, text.FlagYes)
	command.Flags().BoolVar(&options.json, jsonFlag, false, text.FlagJSON)
	command.Flags().BoolVar(&options.discard, discardFlag, false, text.FlagDiscardEscrow)
	return command
}

func runEscrowAccept(ctx context.Context, console *cli.Console, options escrowAcceptOptions, chainID, contract string) error {
	domain, err := state.ParseEscrowDomain(chainID, contract)
	if err != nil {
		return cli.ConfigurationFailure(err)
	}
	configuration, err := options.profile.Config()
	if err != nil {
		return err
	}
	contractHex := domain.VerifyingContract.Hex()
	if err := confirm(console, options.yes, text.EscrowAcceptConfirm(domain.ChainID, contractHex)); err != nil {
		return err
	}
	result, err := local.AcceptEscrowDomain(ctx, configuration, local.EscrowAcceptConfig{
		Domain: domain, DiscardUnclaimed: options.discard,
	})
	if errors.Is(err, local.ErrUnclaimedVouchers) {
		return cli.Fail(cli.ExitConfigurationError, err, text.EnrollUnclaimedVouchersHint)
	}
	if err != nil {
		return err
	}
	if options.json {
		return writeJSON(console.Out, result)
	}
	if _, err := fmt.Fprintln(console.Out, view.Success(text.EscrowAccepted(domain.ChainID, contractHex))); err != nil {
		return fmt.Errorf("pinned escrow %s, but could not print the confirmation: %w", contractHex, err)
	}
	return nil
}
