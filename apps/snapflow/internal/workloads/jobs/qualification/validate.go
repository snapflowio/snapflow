// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package qualification

import (
	"errors"
	"fmt"
	"path/filepath"
	"slices"
	"time"

	"github.com/distribution/reference"
	"github.com/snapflowio/snapflow/internal/supplychain/release"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const minimumNonceLength = 32

func validate(cfg Config, request *apiclient.MachineQualificationRequest, now time.Time) error {
	checks := []func() error{
		cfg.validate,
		func() error { return validateTimeBounds(request, now) },
		func() error { return validatePolicy(request) },
		func() error { return validateBinding(cfg, request) },
		func() error { return validateCheckSet(request) },
		func() error { return validateWorkLimits(request.WorkLimits) },
		func() error { return validateCanary(request.Canary) },
		func() error { return validateWorkDirectory(cfg.WorkDirectory) },
	}
	for _, check := range checks {
		if err := check(); err != nil {
			return err
		}
	}
	return nil
}

func (cfg Config) validate() error {
	if err := cfg.Identity.Validate(); err != nil {
		return fmt.Errorf("validate machine qualification identity: %w", err)
	}
	return nil
}

func validateTimeBounds(request *apiclient.MachineQualificationRequest, now time.Time) error {
	if request.ExpiresAt.Before(now) || request.IssuedAt.After(now.Add(maximumClockSkew)) {
		return errors.New("machine qualification request is expired or has invalid time bounds")
	}
	return nil
}

func validatePolicy(request *apiclient.MachineQualificationRequest) error {
	if request.SchemaVersion != apiclient.MachineQualificationRequestSchemaVersionN1 ||
		request.PolicyVersion != policyVersion || request.Audience != expectedAudience {
		return errors.New("machine qualification request uses an unsupported schema, policy, or audience")
	}
	return nil
}

func validateBinding(cfg Config, request *apiclient.MachineQualificationRequest) error {
	identityBound := request.MachineId.String() == cfg.Identity.MachineID && request.MachineKeyId == cfg.Identity.KeyID
	sessionBound := request.SessionId.String() == cfg.SessionID && request.SessionGeneration == cfg.SessionGeneration
	if !identityBound || !sessionBound {
		return errors.New("machine qualification request identity or session binding is invalid")
	}
	if len(request.Nonce) < minimumNonceLength || !release.ValidSHA256(request.InputFingerprint) || !release.ValidSHA256(cfg.ReleaseDigest) {
		return errors.New("machine qualification nonce or digest binding is invalid")
	}
	return nil
}

func validateCheckSet(request *apiclient.MachineQualificationRequest) error {
	checks := slices.Clone(request.RequestedCheckIds)
	slices.Sort(checks)
	expected := slices.Clone(requiredChecks())
	slices.Sort(expected)
	if !slices.Equal(checks, expected) {
		return errors.New("machine qualification check set does not match policy")
	}
	return nil
}

func validateWorkLimits(limits apiclient.MachineQualificationWorkLimits) error {
	if !withinLimit(int64(limits.MaximumDurationSeconds), maximumDurationSeconds) ||
		!withinLimit(limits.DiskSampleBytes, maximumDiskSampleBytes) ||
		!withinLimit(int64(limits.CpuIterations), maximumCPUIterations) {
		return errors.New("machine qualification work limits exceed policy")
	}
	return nil
}

func withinLimit(value, maximum int64) bool {
	return value > 0 && value <= maximum
}

func validateCanary(canary apiclient.MachineQualificationCanary) error {
	parsedCanary, err := reference.ParseAnyReference(canary.Snapshot)
	if err != nil {
		return fmt.Errorf("machine qualification canary snapshot is invalid: %w", err)
	}
	if _, immutable := parsedCanary.(reference.Digested); !immutable {
		return errors.New("machine qualification canary snapshot must use an immutable digest")
	}
	if canary.Cpu <= 0 || canary.MemoryGiB <= 0 || canary.StorageGiB <= 0 {
		return errors.New("machine qualification canary resources must be positive")
	}
	return nil
}

func validateWorkDirectory(directory string) error {
	if !filepath.IsAbs(directory) {
		return errors.New("machine qualification work directory must be absolute")
	}
	return nil
}
