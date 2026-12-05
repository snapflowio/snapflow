// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package main

import (
	"context"
	"errors"
	"fmt"
	"log/slog"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/snapflowio/common-go/pkg/guestspec"
	"github.com/snapflowio/common-go/pkg/logging"
	"github.com/snapflowio/guest/cmd/snapflow-guest/config"
	"github.com/snapflowio/guest/internal/common"
	"github.com/snapflowio/guest/internal/gitrepo"
	"github.com/snapflowio/guest/internal/lifecycle"
	"github.com/snapflowio/guest/internal/sandbox"
	"github.com/snapflowio/guest/internal/session"
	"github.com/snapflowio/guest/internal/ssh"
	"github.com/snapflowio/guest/internal/terminal"
	"github.com/snapflowio/guest/internal/toolbox"
	"github.com/snapflowio/microvm-go/guest"
	"golang.org/x/sync/errgroup"
	"gopkg.in/natefinch/lumberjack.v2"
)

var version = "v0.0.0-dev"

const (
	exitSuccess            = 0
	exitRuntimeError       = 1
	exitConfigurationError = 2
	stateDirectoryMode     = 0o755
	entrypointCommand      = "entrypoint"
	entrypointLogsCommand  = "logs"
)

const (
	logFilePath   = "/tmp/snapflow-guest.log"
	logMaxSizeMB  = 100
	logMaxBackups = 5
	logMaxAgeDays = 14
	logCompress   = true
)

const terminationGracePeriod = 5 * time.Second

type component struct {
	name string
	run  func(context.Context) error
}

func main() {
	if len(os.Args) == 2 && os.Args[1] == ssh.SFTPServerCommand {
		os.Exit(runSFTPServer())
	}
	os.Exit(run())
}

func runSFTPServer() int {
	if err := ssh.ServeSFTP(); err != nil {
		logger := slog.New(logging.NewHandler(logging.Options{Writer: os.Stderr, Level: logging.BuildLevel, NoColor: true}))
		logger.Error("SFTP server stopped", "error", err)
		return exitRuntimeError
	}
	return exitSuccess
}

func run() int {
	consoleHandler := logging.NewHandler(logging.Options{Writer: os.Stdout, Level: logging.BuildLevel})
	logger := slog.New(consoleHandler)
	slog.SetDefault(logger)
	slog.SetLogLoggerLevel(slog.LevelDebug)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	args := os.Args[1:]
	if len(args) == 2 && args[0] == entrypointCommand && args[1] == entrypointLogsCommand {
		return printEntrypointLogs(ctx, logger)
	}
	if err := os.MkdirAll(common.StateDirectory, stateDirectoryMode); err != nil {
		logger.Error("Failed to prepare the state directory", "path", common.StateDirectory, "error", err)
		return exitConfigurationError
	}

	cfg, err := config.Load()
	if err != nil {
		logger.Error("Failed to get config", "error", err)
		return exitConfigurationError
	}
	logWriter := &lumberjack.Logger{
		Filename:   logFilePath,
		MaxSize:    logMaxSizeMB,
		MaxAge:     logMaxAgeDays,
		MaxBackups: logMaxBackups,
		LocalTime:  true,
		Compress:   logCompress,
	}
	defer func() {
		if err := logWriter.Close(); err != nil {
			logger.Error("Failed to close daemon log file", "path", logFilePath, "error", err)
		}
	}()
	fileHandler := logging.NewHandler(logging.Options{Writer: logWriter, Level: logging.BuildLevel, NoColor: true})
	logger = slog.New(slog.NewMultiHandler(consoleHandler, fileHandler))
	slog.SetDefault(logger)
	gitrepo.ConfigureTransport()
	if err := sandbox.ProtectAgentFromOOM(); err != nil {
		logger.Warn("Failed to protect the guest daemon from the OOM killer", "error", err)
	}

	if err := serve(ctx, logger, cfg); err != nil {
		logger.Error("Guest daemon stopped", "error", err)
		return exitRuntimeError
	}
	logger.Info("Shutdown complete")
	return exitSuccess
}

func printEntrypointLogs(ctx context.Context, logger *slog.Logger) int {
	err := session.PrintEntrypointLogs(ctx, os.Stdout, os.Stderr)
	switch {
	case err == nil:
		return exitSuccess
	case errors.Is(err, os.ErrNotExist):
		logger.Warn("Logs not found, please check if correct entrypoint was provided for sandbox.")
	default:
		logger.Error("Failed to read entrypoint log file", "error", err)
	}
	return exitRuntimeError
}

func serve(ctx context.Context, logger *slog.Logger, cfg config.Config) error {
	workDir, err := os.Getwd()
	if err != nil {
		return fmt.Errorf("resolve the working directory: %w", err)
	}
	sessions := session.New(session.Config{
		ConfigDir:              common.StateDirectory,
		TerminationGracePeriod: terminationGracePeriod,
	}, session.Dependencies{Logger: logger})
	if err := sessions.Prepare(); err != nil {
		return err
	}
	return supervise(ctx, []component{
		{name: "lifecycle", run: lifecycle.New(logger, guestspec.LifecycleSocket).Run},
		{name: "toolbox", run: toolbox.New(toolbox.Config{
			Version:               version,
			WorkDir:               workDir,
			ComputerUsePluginPath: cfg.ComputerUsePluginPath,
			AuthTokenFile:         guest.ServiceCredentialPath(guestspec.ToolboxService),
			AuthHeader:            guestspec.AuthHeader,
			BindAddress:           cfg.BindAddress,
		}, toolbox.Dependencies{Logger: logger, Sessions: sessions}).Run},
		{name: "terminal", run: terminal.New(terminal.Config{
			BindAddress:   cfg.BindAddress,
			AuthHeader:    guestspec.AuthHeader,
			AuthTokenFile: guest.ServiceCredentialPath(guestspec.TerminalService),
		}, terminal.Dependencies{Logger: logger}).Run},
		{name: "ssh", run: ssh.New(ssh.Config{
			WorkDir:       workDir,
			AuthTokenFile: guest.ServiceCredentialPath(guestspec.SSHService),
			BindAddress:   cfg.BindAddress,
		}, ssh.Dependencies{Logger: logger}).Run},
	})
}

func supervise(ctx context.Context, components []component) error {
	group, groupContext := errgroup.WithContext(ctx)
	for _, registered := range components {
		group.Go(func() error {
			err := registered.run(groupContext)
			switch {
			case err != nil:
				return fmt.Errorf("%s: %w", registered.name, err)
			case groupContext.Err() == nil:
				return fmt.Errorf("%s stopped unexpectedly", registered.name)
			default:
				return nil
			}
		})
	}
	return group.Wait()
}
