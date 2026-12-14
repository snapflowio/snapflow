// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package config

import (
	"errors"
	"fmt"
	"log/slog"
	"net/url"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"time"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/common-go/pkg/logging"
)

const (
	developmentWorkloadData        = "/var/lib/snapflow-development/workloads"
	developmentMachineState        = deployment.DevelopmentStateRoot + "/machine-state/snapflow/machine"
	sshHostKeyName                 = "ssh_host_ed25519"
	developmentSSHHostKeyFile      = developmentMachineState + "/" + sshHostKeyName
	developmentSnapshotManagerPort = 5001
	developmentEdgeHTTPPort        = 8082
	productionMachineState         = "/var/lib/snapflow/machine"
	productionWorkloadData         = "/var/lib/snapflow/workloads"
	productionSSHHostKeyFile       = productionMachineState + "/" + sshHostKeyName

	stateDirectoryEnvironment   = "STATE_DIRECTORY"
	runtimeDirectoryEnvironment = "RUNTIME_DIRECTORY"
	ChainRPCURLEnvironment      = "SNAPFLOW_CHAIN_RPC_URL"
	defaultLogLevel             = slog.LevelInfo

	DevelopmentMachineName                 = "local-machine"
	DevelopmentEnrollmentSecretEnvironment = "SNAPFLOW_DEVELOPMENT_MACHINE_ENROLLMENT_SECRET"

	DefaultTemplateMaxUnusedAge = 24 * time.Hour
	DefaultTemplatePoolSize     = 1
	DefaultBuilderWorkspaceGiB  = 20
	DefaultNetworkPoolSize      = 2
	DefaultMaxUnclaimedFloat    = 25_000_000
)

const (
	machineStateIndex = iota
	workloadStateIndex
	serviceStateDirectories
)

type Config struct {
	Profile    Profile
	Log        LogConfig
	Machine    MachineConfig
	Runtime    RuntimeConfig
	SSH        SSHConfig
	Settlement SettlementConfig
}

type SettlementConfig struct {
	MaxUnclaimedFloat int64
	ChainRPCURL       string
}

type LogConfig struct {
	Level slog.Level
}

type MachineConfig struct {
	StateDirectory string
}

type RuntimeConfig struct {
	DataDirectory         string
	ReleaseRoot           string
	ManagementRuntimeRoot string
	MachineServicePorts   []uint16
	OfferedVCPUs          int64
	OfferedMemoryGiB      int64
	OfferedDiskGiB        int64
	TemplateMaxUnusedAge  time.Duration
	TemplatePoolSize      int
	BuilderWorkspaceGiB   int64
	NetworkPoolSize       int
}

type SSHConfig struct {
	HostKeyFile string
}

func Load(name deployment.Profile) (*Config, error) {
	selectedProfile, err := RuntimeProfile(name)
	if err != nil {
		return nil, err
	}
	configuration := defaults(selectedProfile)
	switch name {
	case deployment.Development:
		configuration.Machine.StateDirectory = developmentMachineState
		configuration.Runtime.DataDirectory = developmentWorkloadData
		configuration.Runtime.MachineServicePorts = []uint16{developmentSnapshotManagerPort, developmentEdgeHTTPPort}
		configuration.SSH.HostKeyFile = developmentSSHHostKeyFile
	case deployment.Production:
	default:
		return nil, fmt.Errorf("unsupported Snapflow profile %q", name)
	}
	if err := applyServiceDirectories(&configuration); err != nil {
		return nil, err
	}
	configuration.Log.Level, err = logging.EnvironmentLevel(configuration.Log.Level)
	if err != nil {
		return nil, err
	}
	if value, ok := os.LookupEnv(ChainRPCURLEnvironment); ok {
		configuration.Settlement.ChainRPCURL = strings.TrimSpace(value)
	}
	if err := configuration.Validate(); err != nil {
		return nil, err
	}
	return &configuration, nil
}

func applyServiceDirectories(cfg *Config) error {
	if value, ok := os.LookupEnv(stateDirectoryEnvironment); ok && value != "" {
		directories := filepath.SplitList(value)
		if len(directories) != serviceStateDirectories {
			return fmt.Errorf("%s lists %d directories, want the machine state and workload directories",
				stateDirectoryEnvironment, len(directories))
		}
		cfg.Machine.StateDirectory = directories[machineStateIndex]
		cfg.Runtime.DataDirectory = directories[workloadStateIndex]
		cfg.SSH.HostKeyFile = filepath.Join(cfg.Machine.StateDirectory, sshHostKeyName)
	}
	if value, ok := os.LookupEnv(runtimeDirectoryEnvironment); ok && value != "" {
		cfg.Runtime.ManagementRuntimeRoot = value
	}
	return nil
}

func defaults(profile Profile) Config {
	return Config{
		Profile: profile,
		Log:     LogConfig{Level: defaultLogLevel},
		Machine: MachineConfig{StateDirectory: productionMachineState},
		Runtime: RuntimeConfig{
			DataDirectory:         productionWorkloadData,
			ReleaseRoot:           profile.InstallationRoot,
			ManagementRuntimeRoot: profile.RuntimeRoot,
			TemplateMaxUnusedAge:  DefaultTemplateMaxUnusedAge,
			TemplatePoolSize:      DefaultTemplatePoolSize,
			BuilderWorkspaceGiB:   DefaultBuilderWorkspaceGiB,
			NetworkPoolSize:       DefaultNetworkPoolSize,
		},
		SSH:        SSHConfig{HostKeyFile: productionSSHHostKeyFile},
		Settlement: SettlementConfig{MaxUnclaimedFloat: DefaultMaxUnclaimedFloat},
	}
}

func (cfg *Config) Validate() error {
	if _, err := RuntimeProfile(cfg.Profile.Name); err != nil {
		return fmt.Errorf("validate Snapflow profile: %w", err)
	}
	if err := cfg.Runtime.validate(cfg.Profile.ProductionSecurity); err != nil {
		return err
	}
	if err := absolutePaths("Snapflow state directory", cfg.Machine.StateDirectory); err != nil {
		return err
	}
	if err := cfg.Settlement.Validate(); err != nil {
		return err
	}
	return absolutePaths("SSH host key", cfg.SSH.HostKeyFile)
}

func (cfg RuntimeConfig) validate(productionSecurity bool) error {
	if err := absolutePaths(
		"runtime data, active release, and management runtime",
		cfg.DataDirectory,
		cfg.ReleaseRoot,
		cfg.ManagementRuntimeRoot,
	); err != nil {
		return err
	}
	if productionSecurity && len(cfg.MachineServicePorts) > 0 {
		return errors.New("guests may only reach machine services in development")
	}
	if cfg.TemplateMaxUnusedAge <= 0 {
		return errors.New("the template maximum unused age must be positive")
	}
	if cfg.TemplatePoolSize < 0 {
		return errors.New("the template pool size cannot be negative")
	}
	if cfg.BuilderWorkspaceGiB <= 0 {
		return errors.New("the builder workspace size must be positive")
	}
	if cfg.NetworkPoolSize < 0 {
		return errors.New("the sandbox network pool size cannot be negative")
	}
	return nil
}

func (cfg SettlementConfig) Validate() error {
	if cfg.MaxUnclaimedFloat <= 0 {
		return errors.New("the maximum unclaimed float must be positive")
	}
	if cfg.ChainRPCURL == "" {
		return nil
	}
	endpoint, err := url.Parse(cfg.ChainRPCURL)
	if err != nil || endpoint.Host == "" || !slices.Contains(chainRPCSchemes(), endpoint.Scheme) {
		return fmt.Errorf("%s must be an http, https, ws or wss URL", ChainRPCURLEnvironment)
	}
	return nil
}

func chainRPCSchemes() []string {
	return []string{"http", "https", "ws", "wss"}
}

func absolutePaths(name string, values ...string) error {
	for _, value := range values {
		if strings.TrimSpace(value) == "" || !filepath.IsAbs(value) {
			return fmt.Errorf("%s paths must be non-empty and absolute", name)
		}
	}
	return nil
}
