// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Licensed under the Apache License, Version 2.0 (the "License");
// you may not use this file except in compliance with the License.
// You may obtain a copy of the License at http://www.apache.org/licenses/LICENSE-2.0
//
// Unless required by applicable law or agreed to in writing, software
// distributed under the License is distributed on an "AS IS" BASIS,
// WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
// See the License for the specific language governing permissions and
// limitations under the License.
//
// SPDX-License-Identifier: Apache-2.0

package protocol

import (
	"crypto/ed25519"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"path"
	"regexp"
	"strings"
	"time"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/guest"

	"github.com/snapflowio/microvm-go/internal/guest/config"
)

const (
	SessionRoute            = "session"
	ReadyRoute              = "ready"
	WorkloadReadyRoute      = "workload/ready"
	RestoreRoute            = "restore"
	ForkPrepareRoute        = "fork/prepare"
	ForkResumeRoute         = "fork/resume"
	SecretsApplyRoute       = "secrets/apply"
	VolumesFreezeRoute      = "volumes/freeze"
	VolumesThawRoute        = "volumes/thaw"
	VolumesFreezeRenewRoute = "volumes/freeze/renew"
	WorkloadStopRoute       = "workload/stop"
	WorkloadKillRoute       = "workload/kill"
	WorkloadSaveRoute       = "workload/save"
	PodStatusRoute          = "pod/status"
	PodExecRoute            = "pod/exec"
	PodArchiveRoute         = "pod/volume/archive"
	PodExtractRoute         = "pod/volume/extract"
	PodStatsRoute           = "pod/stats"
	ContainerRestartRoute   = "pod/containers/restart"
	LogsStreamRoute         = guest.LogsStreamRoute
)

const (
	Port                       = 2223
	WorkloadSecretsPath        = "/run/microvm-go/workload-secrets.json"
	WorkloadSecretsAppliedPath = "/run/microvm-go/workload-secrets.applied"
	WorkloadInitPath           = "/run/microvm-go/workload-init.json"
	WorkloadGatePath           = "/run/microvm-go/workload-init.ready"
	WorkloadAppliedPath        = "/run/microvm-go/workload-init.applied"
	WorkloadStartedPath        = "/run/microvm-go/workload-started"
)

const (
	GuestSessionHeader             = "X-Snapflow-Guest-Session"
	MachineSessionHeader           = "X-Snapflow-Host-Session"
	GuestSessionSignatureAlgorithm = "ed25519"
	GuestSessionSignatureDomain    = "snapflow.guest.session"
	GuestSessionInvalidCode        = "GUEST_SESSION_INVALID"
	SessionRenewalMargin           = time.Minute
)

const MaxFrozenVolumes = 16

type FreezeVolumesRequest struct {
	MountPaths []string `json:"mountPaths"`
}

func (r FreezeVolumesRequest) Validate() error {
	if len(r.MountPaths) == 0 || len(r.MountPaths) > MaxFrozenVolumes {
		return fmt.Errorf("volume freeze requires between one and %d mount paths", MaxFrozenVolumes)
	}
	seen := make(map[string]struct{}, len(r.MountPaths))
	for _, mountPath := range r.MountPaths {
		if !path.IsAbs(mountPath) || path.Clean(mountPath) != mountPath || mountPath == "/" {
			return fmt.Errorf("volume mount path %q must be a clean absolute non-root path", mountPath)
		}
		if _, exists := seen[mountPath]; exists {
			return fmt.Errorf("volume mount path %q is duplicated", mountPath)
		}
		seen[mountPath] = struct{}{}
	}
	return nil
}

type SessionRequest struct {
	ProtocolVersion  int    `json:"protocolVersion"`
	MachineSessionID string `json:"machineSessionId"`
}

type SessionIdentity struct {
	ProtocolVersion  int    `json:"protocolVersion"`
	BuildDigest      string `json:"buildDigest"`
	BootID           string `json:"bootId"`
	InstanceID       string `json:"instanceId"`
	GenerationID     string `json:"generationId"`
	MachineSessionID string `json:"machineSessionId"`
	GuestSessionID   string `json:"guestSessionId"`
	GuestPublicKey   string `json:"guestPublicKey"`
	GuestKeyID       string `json:"guestKeyId"`
	ExpiresAt        string `json:"expiresAt"`
}

type SessionResponse struct {
	SessionIdentity
	Algorithm string `json:"algorithm"`
	Signature string `json:"signature"`
}

type Problem struct {
	Code      string                       `json:"code"`
	Message   string                       `json:"message"`
	Retryable bool                         `json:"retryable"`
	Details   *guest.ControlProblemDetails `json:"details,omitempty"`
}

const (
	maxSecretEnvironmentEntries      = 1024
	maxSecretEnvironmentBytes        = 1 << 20
	maxJSONEscapedByteFactor         = 6
	MaxSecretEnvironmentPayloadBytes = (maxSecretEnvironmentBytes+maxSecretEnvironmentEntries*128)*maxJSONEscapedByteFactor + 1024
	maxWorkloadArguments             = 256
	maxWorkloadArgumentBytes         = 16 * 1024
)

var (
	environmentNamePattern          = regexp.MustCompile(`^[A-Za-z_][A-Za-z0-9_]{0,127}$`)
	containerEnvironmentNamePattern = regexp.MustCompile(`^[^=\x00]+$`)
)

const (
	TokenHeader = "X-MicroVM-Control-Token"
)

type RestoredIdentity struct {
	InstanceID         string            `json:"instanceId"`
	GenerationID       string            `json:"generationId"`
	GuestServiceTokens map[string]string `json:"guestServiceTokens,omitempty"`
	AuthToken          string            `json:"controlAuthToken"`
	Hostname           string            `json:"hostname"`
	MachineID          string            `json:"machineId"`
	MachineUnixNano    int64             `json:"machineUnixNano"`
	RandomSeed         []byte            `json:"randomSeed"`
}

const RandomSeedBytes = 64

type RestoreRequest struct {
	Identity RestoredIdentity           `json:"identity"`
	Workload *InitializeWorkloadRequest `json:"workload,omitempty"`
	Session  SessionRequest             `json:"session"`
}

type RestoreResponse struct {
	Session SessionResponse `json:"session"`
}

const (
	RestoreStepRequest  = "request"
	RestoreStepIdentity = "identity"
	RestoreStepResume   = "resume"
	RestoreStepWorkload = "workload"
	RestoreStepSession  = "session"
)

type Response struct {
	Status                string `json:"status"`
	AcceptedRequestDigest string `json:"acceptedRequestDigest"`
}

type ApplySecretsRequest struct {
	Values map[string]string `json:"values"`
}

type InitializeWorkloadRequest struct {
	InstanceID   string                `json:"instanceId"`
	GenerationID string                `json:"generationId"`
	SecretEnv    map[string]string     `json:"secretEnv,omitempty"`
	Pod          guestconfig.PodConfig `json:"pod"`
}

func (r ApplySecretsRequest) Validate() error {
	return validateEnvironment(r.Values, true, environmentNamePattern)
}

func (r InitializeWorkloadRequest) Validate() error {
	if strings.TrimSpace(r.InstanceID) == "" || strings.TrimSpace(r.GenerationID) == "" {
		return fmt.Errorf("workload instance and generation identities are required")
	}
	if err := validateEnvironment(r.SecretEnv, false, environmentNamePattern); err != nil {
		return fmt.Errorf("validate workload secret environment: %w", err)
	}
	for _, container := range r.Pod.Containers {
		if err := validateContainerInitialization(container); err != nil {
			return fmt.Errorf("validate container %q: %w", container.Name, err)
		}
	}
	return r.Pod.Validate()
}

func validateContainerInitialization(container guestconfig.ContainerConfig) error {
	if strings.TrimSpace(container.User) == "" {
		return fmt.Errorf("workload OS user is required")
	}
	if err := validateEnvironment(container.Env, false, containerEnvironmentNamePattern); err != nil {
		return fmt.Errorf("validate workload environment: %w", err)
	}
	if len(container.Args) > maxWorkloadArguments {
		return fmt.Errorf("workload entrypoint exceeds %d arguments", maxWorkloadArguments)
	}
	for _, argument := range container.Args {
		if len(argument) > maxWorkloadArgumentBytes {
			return fmt.Errorf("workload entrypoint argument exceeds %d bytes", maxWorkloadArgumentBytes)
		}
	}
	return nil
}

func validateEnvironment(values map[string]string, requireValues bool, names *regexp.Regexp) error {
	if requireValues && len(values) == 0 {
		return fmt.Errorf("at least one environment value is required")
	}
	if len(values) > maxSecretEnvironmentEntries {
		return fmt.Errorf("environment exceeds %d entries", maxSecretEnvironmentEntries)
	}
	total := 0
	for name, value := range values {
		if !names.MatchString(name) {
			return fmt.Errorf("environment contains an invalid variable name")
		}
		total += len(name) + len(value)
		if total > maxSecretEnvironmentBytes {
			return fmt.Errorf("environment exceeds %d bytes", maxSecretEnvironmentBytes)
		}
	}
	return nil
}

func VerifyGuestSessionResponse(response SessionResponse) error {
	if response.Algorithm != GuestSessionSignatureAlgorithm {
		return fmt.Errorf("guest session signature algorithm is unsupported")
	}
	publicKey, err := base64.RawURLEncoding.DecodeString(response.GuestPublicKey)
	if err != nil || len(publicKey) != ed25519.PublicKeySize {
		return fmt.Errorf("guest session public key is invalid")
	}
	if response.GuestKeyID != GuestKeyID(ed25519.PublicKey(publicKey)) {
		return fmt.Errorf("guest session key identifier does not match its public key")
	}
	signature, err := base64.RawURLEncoding.DecodeString(response.Signature)
	if err != nil || len(signature) != ed25519.SignatureSize {
		return fmt.Errorf("guest session signature is invalid")
	}
	message, err := GuestSessionSigningMessage(response.SessionIdentity)
	if err != nil {
		return err
	}
	if !ed25519.Verify(ed25519.PublicKey(publicKey), message, signature) {
		return fmt.Errorf("guest session signature verification failed")
	}
	return nil
}

func GuestSessionSigningMessage(identity SessionIdentity) ([]byte, error) {
	payload, err := json.Marshal(identity)
	if err != nil {
		return nil, fmt.Errorf("encode guest session identity: %w", err)
	}
	digest := sha256.Sum256(payload)
	return []byte(fmt.Sprintf(
		"%s.%s.sha256:%s",
		GuestSessionSignatureAlgorithm,
		GuestSessionSignatureDomain,
		hex.EncodeToString(digest[:]),
	)), nil
}

func GuestKeyID(publicKey ed25519.PublicKey) string {
	digest := sha256.Sum256(publicKey)
	return "ed25519:" + hex.EncodeToString(digest[:16])
}

func (r RestoredIdentity) Validate() error {
	if strings.TrimSpace(r.InstanceID) == "" {
		return fmt.Errorf("instanceId is required")
	}
	if strings.TrimSpace(r.GenerationID) == "" {
		return fmt.Errorf("generationId is required")
	}
	if len(r.AuthToken) < guest.MinimumCredentialLength {
		return fmt.Errorf("control authentication token must contain at least %d characters", guest.MinimumCredentialLength)
	}
	for name, token := range r.GuestServiceTokens {
		if strings.TrimSpace(name) == "" || len(token) < guest.MinimumCredentialLength {
			return fmt.Errorf("guest service tokens require a name and at least %d characters", guest.MinimumCredentialLength)
		}
	}
	if strings.TrimSpace(r.Hostname) == "" || len(r.Hostname) > maximumHostnameLength {
		return fmt.Errorf("hostname must contain between 1 and %d characters", maximumHostnameLength)
	}
	if !machineIDPattern.MatchString(r.MachineID) {
		return fmt.Errorf("machineId must be 32 lowercase hexadecimal characters")
	}
	if r.MachineUnixNano <= 0 {
		return fmt.Errorf("machineUnixNano must be positive")
	}
	if len(r.RandomSeed) != RandomSeedBytes {
		return fmt.Errorf("randomSeed must contain %d bytes", RandomSeedBytes)
	}
	return nil
}

func (r RestoreRequest) Validate() error {
	if err := r.Identity.Validate(); err != nil {
		return fmt.Errorf("restored identity: %w", err)
	}
	if err := ValidateSessionRequest(r.Session); err != nil {
		return fmt.Errorf("restored session: %w", err)
	}
	if r.Workload == nil {
		return nil
	}
	if err := r.Workload.Validate(); err != nil {
		return fmt.Errorf("restored workload: %w", err)
	}
	if r.Workload.InstanceID != r.Identity.InstanceID || r.Workload.GenerationID != r.Identity.GenerationID {
		return fmt.Errorf("restored workload identity does not match the restored guest identity")
	}
	return nil
}

var machineIDPattern = regexp.MustCompile(`^[a-f0-9]{32}$`)

const maximumHostnameLength = 63

func ValidateSessionRequest(request SessionRequest) error {
	if request.ProtocolVersion != guest.ProtocolVersion ||
		uuid.Validate(request.MachineSessionID) != nil {
		return &guest.ControlProblem{Status: http.StatusBadRequest, Code: "GUEST_PROTOCOL_INCOMPATIBLE", Message: "Guest protocol version or features are incompatible"}
	}
	return nil
}
