// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package localapi

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net"
	"net/http"
	"os"
	"sync"
	"sync/atomic"
	"time"

	"github.com/snapflowio/common-go/pkg/apierror"
	"github.com/snapflowio/microvm-go"
	"github.com/snapflowio/snapflow/internal/agent/localapi/contract"
	"github.com/snapflowio/snapflow/libs/api-client-go/apiclient"
)

const (
	updateSocketFileMode = 0o600
	maximumUpdateBytes   = 64 << 10
	downloadReportPeriod = 200 * time.Millisecond
)

type machineUpdates interface {
	PublishUpdateStatus(context.Context, apiclient.MachineUpdateStatus) error
}

type guestPreparer interface {
	PrepareGuest(ctx context.Context, guestReference string, controlProtocol int, report func(microvm.BundleDownload)) error
}

type jobDrainer interface {
	Drain(ctx context.Context, drained func() error) error
}

func listenUpdateSocket(ctx context.Context, path string) (net.Listener, error) {
	if err := os.Remove(path); err != nil && !errors.Is(err, os.ErrNotExist) {
		return nil, fmt.Errorf("remove stale Snapflow update socket %s: %w", path, err)
	}
	listener, err := (&net.ListenConfig{}).Listen(ctx, contract.UnixNetwork, path)
	if err != nil {
		return nil, fmt.Errorf("listen on Snapflow update socket %s: %w", path, err)
	}
	if err := os.Chmod(path, updateSocketFileMode); err != nil {
		return nil, errors.Join(fmt.Errorf("restrict Snapflow update socket %s: %w", path, err), listener.Close())
	}
	return listener, nil
}

func (handlers *handlers) updateRoutes() *http.ServeMux {
	mux := http.NewServeMux()
	mux.HandleFunc(http.MethodGet+" "+contract.HealthRoute, handlers.health)
	mux.HandleFunc(http.MethodPost+" "+contract.UpdatePrepareRoute, handlers.prepareUpdate)
	mux.HandleFunc(http.MethodPost+" "+contract.UpdateDrainRoute, handlers.drainJobs)
	mux.HandleFunc(http.MethodPost+" "+contract.UpdateStatusRoute, handlers.publishUpdateStatus)
	mux.HandleFunc(http.MethodGet+" "+contract.GPURoute, handlers.readGPU)
	mux.HandleFunc(http.MethodPut+" "+contract.GPURoute, handlers.rentGPU)
	mux.HandleFunc(http.MethodPut+" "+contract.GPUCardRoute, handlers.controlGPUCard)
	return mux
}

func (handlers *handlers) prepareUpdate(writer http.ResponseWriter, request *http.Request) {
	var prepare contract.PrepareUpdateRequest
	if !handlers.decodeUpdate(writer, request, &prepare) {
		return
	}
	ctx := request.Context()
	writer.Header().Set(contract.ContentTypeHeader, contract.ContentTypeJSONLines)
	outcome := contract.PrepareUpdateEvent{Prepared: true}
	reportErr, err := reportingDownloads(writer, func(report func(microvm.BundleDownload)) error {
		return handlers.guests.PrepareGuest(ctx, prepare.GuestReference, prepare.ControlProtocol, report)
	})
	if err != nil {
		handlers.logger.WarnContext(ctx, "Snapflow update request failed", "path", request.URL.Path, "error", err)
		outcome = contract.PrepareUpdateEvent{Failure: err.Error()}
	}
	if err := errors.Join(reportErr, json.NewEncoder(writer).Encode(outcome)); err != nil && ctx.Err() == nil {
		handlers.logger.WarnContext(ctx, "Failed to report the Snapflow update's download", "error", err)
	}
}

func reportingDownloads(
	writer http.ResponseWriter, prepare func(report func(microvm.BundleDownload)) error,
) (reportErr, prepareErr error) {
	var latest atomic.Pointer[microvm.BundleDownload]
	var reports sync.WaitGroup
	prepared := make(chan struct{})
	reports.Go(func() { reportErr = writeDownloads(writer, &latest, prepared) })
	func() {
		defer reports.Wait()
		defer close(prepared)
		prepareErr = prepare(func(download microvm.BundleDownload) { latest.Store(&download) })
	}()
	return reportErr, prepareErr
}

func writeDownloads(writer http.ResponseWriter, latest *atomic.Pointer[microvm.BundleDownload], prepared <-chan struct{}) error {
	ticker := time.NewTicker(downloadReportPeriod)
	defer ticker.Stop()
	for {
		select {
		case <-prepared:
			return nil
		case <-ticker.C:
		}
		download := latest.Swap(nil)
		if download == nil {
			continue
		}
		current := contract.GuestDownload(*download)
		if err := json.NewEncoder(writer).Encode(contract.PrepareUpdateEvent{Download: &current}); err != nil {
			return fmt.Errorf("write the download progress: %w", err)
		}
		if err := http.NewResponseController(writer).Flush(); err != nil {
			return fmt.Errorf("send the download progress: %w", err)
		}
	}
}

func (handlers *handlers) drainJobs(writer http.ResponseWriter, request *http.Request) {
	ctx := request.Context()
	err := handlers.jobs.Drain(ctx, func() error {
		handlers.writeJSON(writer, request, contract.DrainedJobsResponse{Drained: true})
		if err := http.NewResponseController(writer).Flush(); err != nil {
			return fmt.Errorf("report drained jobs: %w", err)
		}
		<-ctx.Done()
		return nil
	})
	if err != nil && ctx.Err() == nil {
		handlers.logger.WarnContext(ctx, "Snapflow job drain failed", "error", err)
	}
}

func (handlers *handlers) decodeUpdate(writer http.ResponseWriter, request *http.Request, body any) bool {
	if err := json.NewDecoder(http.MaxBytesReader(writer, request.Body, maximumUpdateBytes)).Decode(body); err != nil {
		handlers.writeFailureStatus(writer, request, http.StatusBadRequest, fmt.Errorf("decode %s request: %w", request.URL.Path, err))
		return false
	}
	return true
}

func (handlers *handlers) publishUpdateStatus(writer http.ResponseWriter, request *http.Request) {
	var status apiclient.MachineUpdateStatus
	if !handlers.decodeUpdate(writer, request, &status) {
		return
	}
	if err := handlers.updates.PublishUpdateStatus(request.Context(), status); err != nil {
		handlers.writeFailure(writer, request, err)
		return
	}
	writer.WriteHeader(http.StatusNoContent)
}

func (handlers *handlers) writeFailure(writer http.ResponseWriter, request *http.Request, err error) {
	status, found := apierror.StatusOf(err)
	if !found {
		status = http.StatusBadGateway
	}
	handlers.writeFailureStatus(writer, request, status, err)
}

func (handlers *handlers) writeFailureStatus(writer http.ResponseWriter, request *http.Request, status int, err error) {
	handlers.logger.WarnContext(request.Context(), "Snapflow update request failed", "path", request.URL.Path, "error", err)
	writer.Header().Set(contract.ContentTypeHeader, contract.ContentTypeJSON)
	writer.WriteHeader(status)
	if encodeErr := json.NewEncoder(writer).Encode(contract.FailureResponse{Message: err.Error()}); encodeErr != nil {
		handlers.logger.WarnContext(request.Context(), "Failed to write the Snapflow update failure",
			"path", request.URL.Path, "error", encodeErr)
	}
}
