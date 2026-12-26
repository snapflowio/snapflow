// Copyright (c) 2026 Snapflow. All rights reserved.
//
// Snapflow is licensed under the GNU Affero General Public License v3.0.
// You may obtain a copy of the license at https://www.gnu.org/licenses/agpl-3.0.html
//
// SPDX-License-Identifier: AGPL-3.0

package toolbox

import (
	"errors"
	"net/http"
	"time"

	"github.com/labstack/echo/v5"
	"github.com/snapflowio/common-go/pkg/httperror"
	"github.com/snapflowio/common-go/pkg/toolboxapi"
	"github.com/snapflowio/computer-use/plugin"
	"github.com/snapflowio/guest/internal/guestenv"
	"github.com/snapflowio/guest/internal/toolbox/computeruse"
	"github.com/snapflowio/guest/internal/toolbox/fs"
	"github.com/snapflowio/guest/internal/toolbox/git"
	"github.com/snapflowio/guest/internal/toolbox/port"
	"github.com/snapflowio/guest/internal/toolbox/process"
	"github.com/snapflowio/guest/internal/toolbox/process/coderun"
	"github.com/snapflowio/guest/internal/toolbox/process/interpreter"
	"github.com/snapflowio/guest/internal/toolbox/process/pty"
	"github.com/snapflowio/guest/internal/toolbox/process/session"
	"github.com/snapflowio/guest/internal/toolbox/proxy"
)

const internalServerErrorCode = "INTERNAL_SERVER_ERROR"

type routerDeps struct {
	ComputerUse *computeruse.LazyComputerUse
	Interpreter *interpreter.Controller
}

func (s *Server) newRouter(deps routerDeps) *echo.Echo {
	r := echo.NewWithConfig(echo.Config{
		Logger: s.logger,
		HTTPErrorHandler: httperror.NewHandler(func(ctx *echo.Context, err error) httperror.Response {
			request := ctx.Request()
			return httperror.Response{
				StatusCode: http.StatusInternalServerError,
				Message:    err.Error(),
				Code:       internalServerErrorCode,
				Timestamp:  time.Now(),
				Path:       request.URL.Path,
				Method:     request.Method,
			}
		}),
		Validator: newRequestValidator(),
	})
	r.Use(httperror.Recovery())
	r.Use(requestLogger())
	r.Use(newCredentialMiddleware(s.cfg.AuthHeader, s.cfg.AuthTokenFile))

	registerSwagger(r)

	r.GET(toolboxapi.VersionPath, s.GetVersion)
	r.POST(toolboxapi.ExecutePath, process.ExecuteCommand)
	r.GET("/user-home-dir", s.GetUserHomeDir)
	r.GET("/work-dir", s.GetWorkDir)

	registerFileRoutes(r.Group("/files", inRequestedContainer))
	s.registerProcessRoutes(r.Group("/process"), deps.Interpreter)
	registerGitRoutes(r.Group("/git", inSandboxContainer))
	computerUseGroup := r.Group("/computeruse")
	registerComputerUseRoutes(computerUseGroup, deps.ComputerUse)

	portGroup := r.Group("/port")
	portGroup.GET("", port.GetPorts)
	portGroup.GET("/:"+port.PortParameter+"/in-use", port.IsPortInUse)

	r.Group("/proxy").Any("/:"+proxy.PortParameter+"/*", proxy.New(s.logger).Serve)
	return r
}

func inSandboxContainer(next echo.HandlerFunc) echo.HandlerFunc {
	return func(ctx *echo.Context) error {
		return guestenv.OnlyContainer.EnterWorkDir(func() error { return next(ctx) })
	}
}

func inRequestedContainer(next echo.HandlerFunc) echo.HandlerFunc {
	return func(ctx *echo.Context) error {
		err := guestenv.RequestedContainer(ctx.Request()).EnterWorkDir(func() error { return next(ctx) })
		switch {
		case errors.Is(err, guestenv.ErrContainerNotNamed):
			return httperror.NewBadRequest(err)
		case errors.Is(err, guestenv.ErrContainerNotRunning):
			return httperror.NewConflict(err)
		default:
			return err
		}
	}
}

func registerFileRoutes(group *echo.Group) {
	group.GET("/", fs.ListFiles)
	group.GET("", fs.ListFiles)
	group.GET("/download", fs.DownloadFile)
	group.GET("/archive", fs.DownloadFolder)
	group.HEAD("/archive", fs.DownloadFolder)
	group.POST("/bulk-download", fs.DownloadFiles)
	group.GET("/find", fs.FindInFiles)
	group.GET("/info", fs.GetFileInfo)
	group.GET("/search", fs.SearchFiles)

	group.POST("/folder", fs.CreateFolder)
	group.POST("/move", fs.MoveFile)
	group.POST("/permissions", fs.SetFilePermissions)
	group.POST("/replace", fs.ReplaceInFiles)
	group.POST("/upload", fs.UploadFile)
	group.POST("/bulk-upload", fs.UploadFiles)

	group.DELETE("/", fs.DeleteFile)
	group.DELETE("", fs.DeleteFile)
}

func (s *Server) registerProcessRoutes(group *echo.Group, interpreterController *interpreter.Controller) {
	group.POST("/code-run", coderun.CodeRun)

	sessionController := session.NewController(s.logger, s.sessions)
	sessionGroup := group.Group("/session")
	sessionGroup.GET("", sessionController.ListSessions)
	sessionGroup.POST("", sessionController.CreateSession)
	sessionGroup.GET("/entrypoint", sessionController.GetEntrypointSession)
	sessionGroup.GET("/entrypoint/logs", sessionController.GetEntrypointLogs)
	sessionGroup.POST("/:sessionId/exec", sessionController.SessionExecuteCommand)
	sessionGroup.GET("/:sessionId", sessionController.GetSession)
	sessionGroup.DELETE("/:sessionId", sessionController.DeleteSession)
	sessionGroup.GET("/:sessionId/command/:commandId", sessionController.GetSessionCommand)
	sessionGroup.POST("/:sessionId/command/:commandId/input", sessionController.SendInput)
	sessionGroup.GET("/:sessionId/command/:commandId/logs", sessionController.GetSessionCommandLogs)

	ptyController := pty.NewController(s.logger)
	ptyGroup := group.Group("/pty")
	ptyGroup.GET("", ptyController.ListPTYSessions)
	ptyGroup.POST("", ptyController.CreatePTYSession)
	ptyGroup.GET("/:sessionId", ptyController.GetPTYSession)
	ptyGroup.DELETE("/:sessionId", ptyController.DeletePTYSession)
	ptyGroup.GET("/:sessionId/connect", ptyController.ConnectPTYSession)
	ptyGroup.POST("/:sessionId/resize", ptyController.ResizePTYSession)

	interpreterGroup := group.Group("/interpreter")
	interpreterGroup.POST("/context", interpreterController.CreateContext)
	interpreterGroup.GET("/context", interpreterController.ListContexts)
	interpreterGroup.DELETE("/context/:id", interpreterController.DeleteContext)
	interpreterGroup.GET("/execute", interpreterController.Execute)
}

func registerGitRoutes(group *echo.Group) {
	group.GET("/branches", git.ListBranches)
	group.GET("/history", git.GetCommitHistory)
	group.GET("/status", git.GetStatus)

	group.POST("/add", git.AddFiles)
	group.POST("/branches", git.CreateBranch)
	group.POST("/checkout", git.CheckoutBranch)
	group.DELETE("/branches", git.DeleteBranch)
	group.POST("/clone", git.CloneRepository)
	group.POST("/commit", git.CommitChanges)
	group.POST("/pull", git.PullChanges)
	group.POST("/push", git.PushChanges)
}

func registerComputerUseRoutes(group *echo.Group, lazy *computeruse.LazyComputerUse) {
	handler := computeruse.Handler{ComputerUse: lazy}
	group.GET("/status", computeruse.WrapStatusHandler(lazy.GetStatus))
	routes := group.Group("", computeruse.AvailabilityMiddleware(lazy))

	routes.POST("/start", handler.StartComputerUse)
	routes.POST("/stop", handler.StopComputerUse)
	routes.GET("/process-status", handler.GetComputerUseStatus)
	routes.GET("/process/:processName/status", handler.GetProcessStatus)
	routes.POST("/process/:processName/restart", handler.RestartProcess)
	routes.GET("/process/:processName/logs", handler.GetProcessLogs)
	routes.GET("/process/:processName/errors", handler.GetProcessErrors)

	routes.GET("/screenshot", computeruse.WrapScreenshotHandler(computeruse.CallWith(lazy, plugin.ComputerUse.TakeScreenshot)))
	routes.GET("/screenshot/region", computeruse.WrapRegionScreenshotHandler(computeruse.CallWith(lazy, plugin.ComputerUse.TakeRegionScreenshot)))
	routes.GET("/screenshot/compressed", computeruse.WrapCompressedScreenshotHandler(computeruse.CallWith(lazy, plugin.ComputerUse.TakeCompressedScreenshot)))
	routes.GET("/screenshot/region/compressed", computeruse.WrapCompressedRegionScreenshotHandler(computeruse.CallWith(lazy, plugin.ComputerUse.TakeCompressedRegionScreenshot)))

	routes.GET("/mouse/position", computeruse.WrapMousePositionHandler(computeruse.Call(lazy, plugin.ComputerUse.GetMousePosition)))
	routes.POST("/mouse/move", computeruse.WrapMoveMouseHandler(computeruse.CallWith(lazy, plugin.ComputerUse.MoveMouse)))
	routes.POST("/mouse/click", computeruse.WrapClickHandler(computeruse.CallWith(lazy, plugin.ComputerUse.Click)))
	routes.POST("/mouse/drag", computeruse.WrapDragHandler(computeruse.CallWith(lazy, plugin.ComputerUse.Drag)))
	routes.POST("/mouse/scroll", computeruse.WrapScrollHandler(computeruse.CallWith(lazy, plugin.ComputerUse.Scroll)))

	routes.POST("/keyboard/type", computeruse.WrapTypeTextHandler(computeruse.RunWith(lazy, plugin.ComputerUse.TypeText)))
	routes.POST("/keyboard/key", computeruse.WrapPressKeyHandler(computeruse.RunWith(lazy, plugin.ComputerUse.PressKey)))
	routes.POST("/keyboard/hotkey", computeruse.WrapPressHotkeyHandler(computeruse.RunWith(lazy, plugin.ComputerUse.PressHotkey)))

	routes.GET("/display/info", computeruse.WrapDisplayInfoHandler(computeruse.Call(lazy, plugin.ComputerUse.GetDisplayInfo)))
	routes.GET("/display/windows", computeruse.WrapWindowsHandler(computeruse.Call(lazy, plugin.ComputerUse.GetWindows)))

	routes.GET("/a11y/tree", computeruse.WrapGetAccessibilityTreeHandler(computeruse.CallWith(lazy, plugin.ComputerUse.GetAccessibilityTree)))
	routes.POST("/a11y/find", computeruse.WrapFindAccessibilityNodesHandler(computeruse.CallWith(lazy, plugin.ComputerUse.FindAccessibilityNodes)))
	routes.POST("/a11y/node/focus", computeruse.WrapFocusAccessibilityNodeHandler(computeruse.RunWith(lazy, plugin.ComputerUse.FocusAccessibilityNode)))
	routes.POST("/a11y/node/invoke", computeruse.WrapInvokeAccessibilityNodeHandler(computeruse.RunWith(lazy, plugin.ComputerUse.InvokeAccessibilityNode)))
	routes.POST("/a11y/node/value", computeruse.WrapSetAccessibilityNodeValueHandler(computeruse.RunWith(lazy, plugin.ComputerUse.SetAccessibilityNodeValue)))
}
