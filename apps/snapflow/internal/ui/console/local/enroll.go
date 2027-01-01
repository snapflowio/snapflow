// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package local

import (
	"context"
	"errors"
	"fmt"
	"io"
	"log/slog"
	"os"
	"strings"

	"github.com/snapflowio/common-go/pkg/deployment"
	"github.com/snapflowio/microvm-go/preflight"
	"github.com/snapflowio/snapflow/internal/agent/doctor"
	"github.com/snapflowio/snapflow/internal/agent/inventory"
	"github.com/snapflowio/snapflow/internal/foundation/config"
	"github.com/snapflowio/snapflow/internal/foundation/hostservice"
	"github.com/snapflowio/snapflow/internal/foundation/state"
	"github.com/snapflowio/snapflow/internal/install"
	"github.com/snapflowio/snapflow/internal/network/control"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/internal/supplychain/updates"
)

const (
	enrollmentUnconfirmed    = "could not confirm this machine's enrollment with the control plane:"
	containerIsolationUnused = "container isolation stays off: it is only for x86_64 virtual servers without nested virtualization"
)

type EnrollPhase string

const (
	EnrollPhaseInspection EnrollPhase = "inspection"
	EnrollPhasePreflight  EnrollPhase = "preflight"
	EnrollPhaseRelease    EnrollPhase = "release"
	EnrollPhaseEnrollment EnrollPhase = "enrollment"
	EnrollPhaseService    EnrollPhase = "service"
)

func EnrollPhases(profile deployment.Profile) []EnrollPhase {
	if profile == deployment.Development {
		return []EnrollPhase{EnrollPhaseInspection, EnrollPhaseEnrollment}
	}
	return []EnrollPhase{
		EnrollPhaseInspection, EnrollPhasePreflight, EnrollPhaseRelease, EnrollPhaseEnrollment, EnrollPhaseService,
	}
}

type EnrollNote string

const (
	EnrollNoteReleaseVerified EnrollNote = "release-verified"
	EnrollNoteAlreadyEnrolled EnrollNote = "already-enrolled"
)

var (
	ErrHostNotReady       = errors.New("this machine does not meet Snapflow's requirements")
	ErrMachineRevoked     = errors.New("this machine is no longer enrolled: it was withdrawn, revoked or deleted in the dashboard")
	ErrIdentityUnreadable = errors.New("this machine's stored keys can no longer be read, usually because the operating system was reinstalled or the disk moved to another machine")
)

type EnrollProgress struct {
	Phase EnrollPhase
	Step  int
	Total int
	Note  EnrollNote
}

type EnrollObserver interface {
	PhaseStarted(EnrollProgress)
	PhaseFinished(EnrollProgress)
	CheckCompleted(doctor.DiagnosticCheck)
}

type EnrollConfig struct {
	Profile deployment.Profile
	Channel updates.Channel
	APIURL  string
	Name    string
	Token   string
	Version string
	Service *ServiceManager
	Log     io.Writer

	AcceptContainerIsolation bool
}

type EnrollResult struct {
	Profile        deployment.Profile `json:"profile"`
	MachineID      string             `json:"machineId,omitempty"`
	OrganizationID string             `json:"organizationId,omitempty"`
	HostAddress    string             `json:"hostAddress,omitempty"`
	Enrolled       bool               `json:"enrolled"`
	DashboardURL   string             `json:"dashboardUrl"`
	MachineURL     string             `json:"machineUrl,omitempty"`
	PayoutsURL     string             `json:"payoutsUrl,omitempty"`
	Ready          bool               `json:"ready"`
	Completed      []EnrollPhase      `json:"completed"`
}

type Enrollment struct {
	cfg     EnrollConfig
	profile config.Profile
	machine *config.Config
}

type enrollRun struct {
	*Enrollment
	observer EnrollObserver
	enroll   bool
	result   *EnrollResult
}

type enrollStep func(context.Context) (EnrollNote, error)

func NewEnrollment(cfg EnrollConfig) (*Enrollment, error) {
	profile, err := config.RuntimeProfile(cfg.Profile)
	if err != nil {
		return nil, err
	}
	machine, err := config.Load(cfg.Profile)
	if err != nil {
		return nil, fmt.Errorf("load Snapflow configuration: %w", err)
	}
	return &Enrollment{cfg: cfg, profile: profile, machine: machine}, nil
}

func (enrollment *Enrollment) Run(ctx context.Context, observer EnrollObserver) (EnrollResult, error) {
	result := EnrollResult{
		Profile: enrollment.cfg.Profile, DashboardURL: enrollment.profile.DashboardURL, Completed: []EnrollPhase{},
	}
	if err := enrollment.acceptIsolation(); err != nil {
		return result, err
	}
	run := &enrollRun{Enrollment: enrollment, observer: observer, result: &result}
	steps := map[EnrollPhase]enrollStep{
		EnrollPhaseInspection: run.inspect,
		EnrollPhasePreflight:  run.preflight,
		EnrollPhaseRelease:    run.installRelease,
		EnrollPhaseEnrollment: run.enrollMachine,
		EnrollPhaseService:    run.startService,
	}
	phases := EnrollPhases(enrollment.cfg.Profile)
	for index, phase := range phases {
		progress := EnrollProgress{Phase: phase, Step: index + 1, Total: len(phases)}
		observer.PhaseStarted(progress)
		note, err := steps[phase](ctx)
		if err != nil {
			return result, err
		}
		progress.Note = note
		observer.PhaseFinished(progress)
		result.Completed = append(result.Completed, phase)
	}
	pages := newDashboardPages(enrollment.profile, result.MachineID)
	result.MachineURL, result.PayoutsURL = pages.machine(), pages.payouts()
	result.Ready = true
	return result, nil
}

func (enrollment *Enrollment) acceptIsolation() error {
	if !enrollment.cfg.AcceptContainerIsolation {
		return nil
	}
	lacking, err := preflight.LacksNestedVirtualization()
	if err != nil {
		return fmt.Errorf("check this machine for virtualization: %w", err)
	}
	if !lacking {
		fmt.Fprintln(enrollment.cfg.Log, containerIsolationUnused)
		return nil
	}
	return state.AcceptContainers(enrollment.machine.Machine.StateDirectory, enrollment.machine.Runtime.DataDirectory)
}

func (run *enrollRun) inspect(ctx context.Context) (EnrollNote, error) {
	directory := run.machine.Machine.StateDirectory
	_, err := state.Inspect(ctx, directory)
	if errors.Is(err, state.ErrNotRegistered) {
		run.enroll = true
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("read this machine's enrollment state in %s: %w", directory, err)
	}
	identity, err := state.LoadIdentity(ctx, directory)
	if errors.Is(err, state.ErrIdentityKeyUnavailable) {
		return "", run.reenroll(fmt.Errorf("%w: %w", ErrIdentityUnreadable, err))
	}
	if err != nil {
		return "", fmt.Errorf("load this machine's identity from %s: %w", directory, err)
	}
	_, err = fetchIdentityStatus(ctx, identity, run.cfg.Version)
	switch {
	case identityRevoked(err):
		return "", run.reenroll(fmt.Errorf("%w: %w", ErrMachineRevoked, err))
	case err != nil:
		fmt.Fprintln(run.cfg.Log, enrollmentUnconfirmed, err)
	}
	run.recordIdentity(identity)
	return "", nil
}

func (run *enrollRun) reenroll(cause error) error {
	if strings.TrimSpace(run.cfg.Token) == "" {
		return cause
	}
	run.enroll = true
	return nil
}

func (run *enrollRun) preflight(ctx context.Context) (EnrollNote, error) {
	if err := hostservice.ApplyKernelSettings(ctx, run.cfg.Log, run.cfg.Log); err != nil {
		return "", err
	}
	report := doctor.CheckMachine(ctx, doctor.DiagnoseConfig{Config: run.machine, Observe: run.observer.CheckCompleted})
	if !report.Ready {
		return "", ErrHostNotReady
	}
	return "", nil
}

func (run *enrollRun) installRelease(ctx context.Context) (EnrollNote, error) {
	if _, err := release.LoadActive(run.profile.InstallationRoot, true); err == nil {
		return EnrollNoteReleaseVerified, prepareReleaseEngine(ctx, run.profile, activeCommand(run.profile))
	}
	channel, err := install.SelectChannel(run.profile, run.cfg.Channel)
	if err != nil {
		return "", fmt.Errorf("select the release channel: %w", err)
	}
	if _, err := install.Install(ctx, run.profile, channel); err != nil {
		return "", fmt.Errorf("install verified Snapflow release: %w", err)
	}
	return "", prepareReleaseEngine(ctx, run.profile, activeCommand(run.profile))
}

func (run *enrollRun) enrollMachine(ctx context.Context) (EnrollNote, error) {
	if !run.enroll {
		return EnrollNoteAlreadyEnrolled, nil
	}
	name, err := machineName(run.cfg.Name)
	if err != nil {
		return "", err
	}
	apiURL := run.cfg.APIURL
	if apiURL == "" {
		apiURL = run.profile.APIURL
	}
	if err := run.profile.ValidateAPIURL(apiURL); err != nil {
		return "", fmt.Errorf("validate control-plane API: %w", err)
	}
	keys, err := state.PendingEnrollmentKeys(ctx, run.machine.Machine.StateDirectory)
	if err != nil {
		return "", fmt.Errorf("prepare this machine's identity and host keys: %w", err)
	}
	gpus, err := preflight.DetectGPUs(ctx, slog.Default())
	if err != nil {
		return "", fmt.Errorf("find this machine's GPUs: %w", err)
	}
	gpuUUIDs := make([]string, 0, len(gpus))
	for _, gpu := range gpus {
		gpuUUIDs = append(gpuUUIDs, gpu.UUID)
	}
	machineInventory, err := inventory.Collect(ctx, gpuUUIDs)
	if err != nil {
		return "", fmt.Errorf("collect this machine's hardware inventory: %w", err)
	}
	identity, err := control.Enroll(ctx, control.Enrollment{
		APIURL: apiURL, Name: name, Token: run.cfg.Token, Version: run.cfg.Version, Inventory: *machineInventory,
	}, keys)
	if err != nil {
		return "", fmt.Errorf("enroll %q with %s: %w", name, apiURL, err)
	}
	if err := state.SaveIdentity(ctx, run.machine.Machine.StateDirectory, identity); err != nil {
		return "", fmt.Errorf("save this machine's identity: %w", err)
	}
	if err := state.DiscardPendingEnrollment(ctx, run.machine.Machine.StateDirectory); err != nil {
		return "", err
	}
	run.recordIdentity(identity)
	run.result.Enrolled = true
	return "", nil
}

func (run *enrollRun) startService(ctx context.Context) (EnrollNote, error) {
	if err := run.cfg.Service.InstallSystemFiles(ctx, run.profile, run.cfg.Log); err != nil {
		return "", err
	}
	if err := run.cfg.Service.EnableAndStart(ctx); err != nil {
		return "", fmt.Errorf("enable Snapflow service: %w", err)
	}
	if err := run.cfg.Service.EnableUpdates(ctx); err != nil {
		return "", fmt.Errorf("enable verified Snapflow updates: %w", err)
	}
	return "", nil
}

func (run *enrollRun) recordIdentity(identity *state.Identity) {
	run.result.MachineID, run.result.OrganizationID = identity.MachineID, identity.OrganizationID
	run.result.HostAddress = identity.HostKey.Address().Hex()
}

func machineName(override string) (string, error) {
	if name := strings.TrimSpace(override); name != "" {
		return name, nil
	}
	name, err := os.Hostname()
	if err != nil {
		return "", fmt.Errorf("resolve this machine's hostname: %w", err)
	}
	return name, nil
}
