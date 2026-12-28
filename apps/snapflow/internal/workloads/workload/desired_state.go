// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package workload

import (
	"encoding/json"
	"errors"
	"fmt"

	"github.com/google/uuid"
	"github.com/snapflowio/microvm-go/guest"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const documentDigestField = "digest"

type rawDesiredWorkload struct {
	SpecDigest string          `json:"specDigest"`
	Spec       json.RawMessage `json:"spec"`
}

type rawDesiredState struct {
	Digest    string               `json:"digest"`
	Workloads []rawDesiredWorkload `json:"workloads"`
	Volumes   *[]string            `json:"volumes"`
}

func DecodeDesiredState(raw json.RawMessage) (*apiclient.MachineWorkloadDesiredState, error) {
	if err := verifyDesiredStateDigests(raw); err != nil {
		return nil, err
	}
	var document apiclient.MachineWorkloadDesiredState
	if err := json.Unmarshal(raw, &document); err != nil {
		return nil, fmt.Errorf("decode the machine desired state: %w", err)
	}
	if err := validateDesiredState(&document); err != nil {
		return nil, fmt.Errorf("invalid machine desired state: %w", err)
	}
	return &document, nil
}

func validateDesiredState(document *apiclient.MachineWorkloadDesiredState) error {
	errs := []error{
		requireUnique("workloads", workloadIDs(document), func(workloadID *string) string {
			return *workloadID
		}),
		requireUnique("images", document.Images, func(image *apiclient.DesiredImage) string {
			return image.Ref
		}),
		requireUnique("environments", document.Environments, func(environment *apiclient.WorkloadEnvironment) string {
			return environment.Id.String()
		}),
		requireUnique("volumes", document.Volumes, func(volumeID *uuid.UUID) string {
			return volumeID.String()
		}),
	}
	if !document.ExpiresAt.After(document.GeneratedAt) {
		errs = append(errs, errors.New("expiresAt must be after generatedAt"))
	}
	for index := range document.Workloads {
		errs = append(errs, validateDesiredWorkload(fmt.Sprintf("workloads[%d]", index), &document.Workloads[index]))
	}
	for index := range document.Images {
		image := &document.Images[index]
		errs = append(errs, requireExactlyOne(fmt.Sprintf("images[%d]", index), map[string]bool{
			"registry": image.Registry != nil,
			"local":    image.Local != nil,
		}))
	}
	return errors.Join(errs...)
}

func workloadIDs(document *apiclient.MachineWorkloadDesiredState) []string {
	ids := make([]string, 0, len(document.Workloads)+len(document.WithheldWorkloads))
	for index := range document.Workloads {
		ids = append(ids, document.Workloads[index].WorkloadId.String())
	}
	for index := range document.WithheldWorkloads {
		ids = append(ids, document.WithheldWorkloads[index].WorkloadId.String())
	}
	return ids
}

func validateDesiredWorkload(field string, workload *apiclient.DesiredWorkload) error {
	source := &workload.Spec.Source
	errs := []error{requireExactlyOne(field+".spec.source", map[string]bool{
		"pod":    source.Pod != nil,
		"backup": source.Backup != nil,
		"fork":   source.Fork != nil,
	})}
	if (workload.Spec.Pod == nil) != (source.Fork != nil) {
		errs = append(errs, fmt.Errorf("%s.spec.pod must be set unless the workload is a fork", field))
	}
	if pod := workload.Spec.Pod; pod != nil {
		if err := guest.ValidatePodMembers(podMembers(pod)); err != nil {
			errs = append(errs, fmt.Errorf("%s.spec.pod: %w", field, err))
		}
	}
	if restore := workload.RestoreFromBackup; restore != nil && (source.Backup == nil || *restore != source.Backup.Ref) {
		errs = append(errs, fmt.Errorf("%s.restoreFromBackup must be the backup source of its spec", field))
	}
	return errors.Join(errs...)
}

func podMembers(pod *apiclient.WorkloadPod) []guest.PodMember {
	members := make([]guest.PodMember, 0, len(pod.Containers))
	for _, container := range pod.Containers {
		member := guest.PodMember{Name: container.Name}
		for _, dependency := range Optional(container.DependsOn) {
			member.DependsOn = append(member.DependsOn, dependency.Container)
		}
		members = append(members, member)
	}
	return members
}

func verifyDesiredStateDigests(raw json.RawMessage) error {
	var document rawDesiredState
	if err := json.Unmarshal(raw, &document); err != nil {
		return fmt.Errorf("decode the machine desired state digests: %w", err)
	}
	var members map[string]json.RawMessage
	if err := json.Unmarshal(raw, &members); err != nil {
		return fmt.Errorf("decode the machine desired state members: %w", err)
	}
	delete(members, documentDigestField)
	unsigned, err := json.Marshal(members)
	if err != nil {
		return fmt.Errorf("encode the unsigned machine desired state: %w", err)
	}
	errs := []error{matchingDigest(documentDigestField, document.Digest, unsigned)}
	if document.Volumes == nil {
		errs = append(errs, errors.New("the machine desired state does not list the volumes the machine keeps"))
	}
	for index, workload := range document.Workloads {
		errs = append(errs, matchingDigest(fmt.Sprintf("workloads[%d].specDigest", index), workload.SpecDigest, workload.Spec))
	}
	return errors.Join(errs...)
}
