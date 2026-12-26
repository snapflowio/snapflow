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
	"strconv"

	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/snapflowio/snapflow/internal/ui/console/update"
	"github.com/snapflowio/snapflow/internal/ui/console/view"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/spf13/cobra"
)

var (
	errGPUMissing      = errors.New("this machine has no GPU")
	errGPUNumberNeeded = errors.New("this machine has several GPUs; add the number of one")
)

type gpuAction struct {
	help      text.Help
	arguments cobra.PositionalArgs
	question  string
	run       func(ctx context.Context, runtimeRoot string, arguments []string) (apiclient.MachineGpu, error)
}

func newGPUCommand(application *App) *cobra.Command {
	command := newGPUAction(application, gpuAction{
		help: text.HelpGPU(), arguments: cobra.NoArgs,
		run: func(ctx context.Context, runtimeRoot string, _ []string) (apiclient.MachineGpu, error) {
			return update.ReadGPU(ctx, runtimeRoot)
		},
	})
	command.AddCommand(
		newGPUAction(application, rentGPU(text.HelpGPUOn(), text.GPURentConfirm, func(rent *apiclient.RentMachineGpu) { rent.RentGpu = true })),
		newGPUAction(application, rentGPU(text.HelpGPUOff(), "", func(rent *apiclient.RentMachineGpu) { rent.RentGpu = false })),
		newGPUAction(application, rentGPU(text.HelpGPUIdle(), "", func(rent *apiclient.RentMachineGpu) { rent.RentGpuOnlyWhenIdle = true })),
		newGPUAction(application, rentGPU(text.HelpGPUAlways(), "", func(rent *apiclient.RentMachineGpu) { rent.RentGpuOnlyWhenIdle = false })),
		newGPUAction(application, controlGPU(text.HelpGPURent(), apiclient.GpuCardActionRent, "")),
		newGPUAction(application, controlGPU(text.HelpGPUFinish(), apiclient.GpuCardActionFinish, "")),
		newGPUAction(application, controlGPU(text.HelpGPUStop(), apiclient.GpuCardActionStopNow, text.GPUStopConfirm)),
	)
	return command
}

func rentGPU(help text.Help, question string, change func(*apiclient.RentMachineGpu)) gpuAction {
	return gpuAction{
		help: help, arguments: cobra.NoArgs, question: question,
		run: func(ctx context.Context, runtimeRoot string, _ []string) (apiclient.MachineGpu, error) {
			current, err := update.ReadGPU(ctx, runtimeRoot)
			if err != nil {
				return apiclient.MachineGpu{}, err
			}
			rent := apiclient.RentMachineGpu{RentGpu: current.RentGpu, RentGpuOnlyWhenIdle: current.RentGpuOnlyWhenIdle}
			change(&rent)
			return update.RentGPU(ctx, runtimeRoot, rent)
		},
	}
}

func controlGPU(help text.Help, action apiclient.GpuCardAction, question string) gpuAction {
	return gpuAction{
		help: help, arguments: cobra.MaximumNArgs(1), question: question,
		run: func(ctx context.Context, runtimeRoot string, arguments []string) (apiclient.MachineGpu, error) {
			current, err := update.ReadGPU(ctx, runtimeRoot)
			if err != nil {
				return apiclient.MachineGpu{}, err
			}
			cardID, err := selectGPU(current.Cards, arguments)
			if err != nil {
				return apiclient.MachineGpu{}, cli.ConfigurationFailure(err)
			}
			return update.ControlGPUCard(ctx, runtimeRoot, apiclient.ControlGpuCard{CardId: cardID, Action: action})
		},
	}
}

func selectGPU(cards []apiclient.MachineGpuCard, arguments []string) (string, error) {
	switch {
	case len(cards) == 0:
		return "", errGPUMissing
	case len(arguments) == 0 && len(cards) == 1:
		return cards[0].Id, nil
	case len(arguments) == 0:
		return "", errGPUNumberNeeded
	}
	number, err := strconv.Atoi(arguments[0])
	if err != nil || number < 1 || number > len(cards) {
		return "", fmt.Errorf("%q is not a GPU of this machine; use a number from 1 to %d", arguments[0], len(cards))
	}
	return cards[number-1].Id, nil
}

func newGPUAction(application *App, action gpuAction) *cobra.Command {
	var options confirmOptions
	command := &cobra.Command{
		Use: action.help.Use, Short: action.help.Short, Long: action.help.Long, Example: action.help.Example, Args: action.arguments,
	}
	command.RunE = func(command *cobra.Command, arguments []string) error {
		return application.action(command, func(console *cli.Console) error {
			return runGPU(command.Context(), console, options, action, arguments)
		})(command, arguments)
	}
	options.profile.Register(command)
	command.Flags().BoolVar(&options.json, jsonFlag, false, text.FlagJSON)
	if action.question != "" {
		command.Flags().BoolVarP(&options.yes, yesFlag, "y", false, text.FlagYes)
	}
	return command
}

func runGPU(ctx context.Context, console *cli.Console, options confirmOptions, action gpuAction, arguments []string) error {
	configuration, err := options.profile.Config()
	if err != nil {
		return err
	}
	if action.question != "" {
		if err := confirm(console, options.yes, action.question); err != nil {
			return err
		}
	}
	current, err := action.run(ctx, configuration.Runtime.ManagementRuntimeRoot, arguments)
	if err != nil {
		return err
	}
	if options.json {
		return writeJSON(console.Out, current)
	}
	if _, err := fmt.Fprintln(console.Out, view.GPU(current, string(configuration.Profile.Name))); err != nil {
		return fmt.Errorf("print the GPUs: %w", err)
	}
	return nil
}
