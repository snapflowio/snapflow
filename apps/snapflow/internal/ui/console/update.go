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

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
	"github.com/snapflowio/snapflow/internal/ui/cli"
	"github.com/snapflowio/snapflow/internal/ui/cli/text"
	"github.com/snapflowio/snapflow/internal/ui/console/local"
	"github.com/snapflowio/snapflow/internal/ui/console/view"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
	"github.com/spf13/cobra"
)

type updateOptions struct {
	profile   cli.ProfileFlags
	channel   string
	json      bool
	scheduled bool
}

func newUpdateCommand(application *App) *cobra.Command {
	options := updateOptions{}
	help := text.HelpUpdate()
	command := &cobra.Command{Use: help.Use, Short: help.Short, Long: help.Long, Example: help.Example, Args: cobra.NoArgs}
	command.RunE = application.action(command, func(console *cli.Console) error {
		return runUpdate(command.Context(), console, options, application.cfg)
	})
	options.profile.Register(command)
	command.Flags().StringVar(&options.channel, channelFlag, "", text.FlagUpdateChannel)
	command.Flags().BoolVar(&options.scheduled, scheduledFlag, false, text.FlagScheduled)
	command.Flags().BoolVar(&options.json, jsonFlag, false, text.FlagJSON)
	return command
}

func runUpdate(
	ctx context.Context, console *cli.Console, options updateOptions, application Config,
) error {
	profile, err := options.profile.Name()
	if err != nil {
		return err
	}
	channel, err := optionalChannel(options.channel)
	if err != nil {
		return err
	}
	if options.scheduled {
		resumeStoppedService(ctx, console, options.profile, profile, application.Version)
	}
	check, err := local.CheckUpdate(ctx, profile, channel)
	if err != nil {
		return maintenanceError(err)
	}
	if !check.UpdateAvailable {
		if options.json {
			return writeJSON(console.Out, check)
		}
		fmt.Fprintln(console.Out, view.Success(text.UpdateCurrent))
		return nil
	}
	if options.scheduled {
		if skipped, err := skipUnlessAllowed(ctx, console, profile, application.Version, check, options.json); skipped || err != nil {
			return err
		}
	}
	manager, err := systemService(options.profile)
	if err != nil {
		return err
	}
	progress := newUpdateProgress(console, options.json)
	defer progress.stop()
	result, err := local.ApplyUpdate(ctx, local.MaintenanceConfig{
		Profile: profile, Release: check.Release, Service: manager, ReleaseFilesInUse: application.ReleaseFilesInUse,
		Log: progress, Progress: progress, Version: application.Version,
	})
	if err != nil {
		return maintenanceError(err)
	}
	progress.stop()
	if options.json {
		return writeJSON(console.Out, result)
	}
	fmt.Fprintln(console.Out, view.Success(text.UpdateAppliedTitle))
	fmt.Fprintln(console.Out, view.Row(text.LabelRelease, result.Version))
	return nil
}

func resumeStoppedService(ctx context.Context, console *cli.Console, selection cli.ProfileFlags, profile deployment.Profile, version string) {
	manager, err := systemService(selection)
	if err == nil {
		err = local.ResumeStoppedService(ctx, local.MaintenanceConfig{
			Profile: profile, Service: manager, Log: console.Err, Progress: newUpdateProgress(console, true), Version: version,
		})
	}
	if err != nil {
		fmt.Fprintln(console.Err, text.UpdateResumeFailed, err)
	}
}

func reportFailedBefore(console *cli.Console, check local.UpdateCheck, asJSON bool) error {
	if asJSON {
		return writeJSON(console.Out, check)
	}
	fmt.Fprintln(console.Out, view.Row(text.UpdateSkipped, text.UpdateFailedBefore(check.AvailableVersion)))
	return nil
}

func skipUnlessAllowed(
	ctx context.Context, console *cli.Console, profile deployment.Profile, version string, check local.UpdateCheck, asJSON bool,
) (bool, error) {
	if check.FailedBefore {
		return true, reportFailedBefore(console, check, asJSON)
	}
	decision, err := local.UpdateDecision(ctx, profile, version, check.AvailableVersion)
	if err != nil {
		return false, maintenanceError(err)
	}
	if decision.UpdateNow {
		return false, nil
	}
	if asJSON {
		return true, writeJSON(console.Out, decision)
	}
	fmt.Fprintln(console.Out, view.Row(text.UpdateDeferred, deferralDetail(decision)))
	return true, nil
}

func deferralDetail(decision *apiclient.MachineUpdateDecision) string {
	switch decision.Reason {
	case apiclient.MachineUpdateDecisionReasonOutsideWindow:
		return text.UpdateOutsideWindow(decision.MaintenanceWindow.StartMinuteUtc, decision.MaintenanceWindow.DurationMinutes)
	case apiclient.MachineUpdateDecisionReasonRolloutHalted:
		return text.UpdateRolloutHalted
	default:
		return text.UpdateRolloutBusy
	}
}

func optionalChannel(value string) (updates.Channel, error) {
	if value == "" {
		return "", nil
	}
	channel, err := updates.ParseChannel(value)
	if err != nil {
		return "", cli.Fail(cli.ExitConfigurationError, err, "")
	}
	return channel, nil
}

func maintenanceError(err error) error {
	if errors.Is(err, local.ErrDevelopmentMaintenance) {
		return cli.Fail(cli.ExitConfigurationError, err, text.Run(text.DevelopmentBootstrapTask))
	}
	return cli.Fail(cli.ExitRuntimeError, fmt.Errorf("%s: %w", text.UpdateStopped, err), text.UpdateStoppedHint)
}
