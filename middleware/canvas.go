package middleware

import (
	"net/http"
	"net/url"
	"slices"
	"strings"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/model"
	"github.com/QuantumNous/new-api/service"
	"github.com/gin-gonic/gin"
)

const canvasGroupHeader = "X-Canvas-Group"

// canvasRelayGroup only applies to provisioned canvas credentials. It does not
// override the configured group, Auto group limits, or current user access.
func canvasRelayGroup(c *gin.Context, token *model.Token, userGroup string) (string, bool) {
	groups := c.Request.Header.Values(canvasGroupHeader)
	c.Request.Header.Del(canvasGroupHeader)
	if len(groups) != 1 {
		return "", false
	}
	group, err := url.PathUnescape(groups[0])
	if err != nil || !service.IsUserSelectableGroup(userGroup, group) {
		return "", false
	}
	switch token.Group {
	case "":
	case "auto":
		if !slices.Contains(service.GetRequestAutoGroups(c, userGroup), group) {
			return "", false
		}
	default:
		if group != token.Group {
			return "", false
		}
	}

	switch c.Request.Method {
	case http.MethodPost:
		switch c.Request.URL.Path {
		case "/v1/chat/completions", "/v1/images/generations", "/v1/images/edits", "/v1/videos", "/v1/audio/speech":
			return group, true
		}
	case http.MethodGet:
		taskPath, ok := strings.CutPrefix(c.Request.URL.Path, "/v1/videos/")
		if ok {
			taskID, suffix, hasSuffix := strings.Cut(taskPath, "/")
			if taskID != "" && (!hasSuffix || suffix == "content") {
				return group, true
			}
		}
	}
	return "", false
}

// RequireCanvasSession rejects PATs and any credential without a live browser
// session. UserAuth must have run first.
func RequireCanvasSession(c *gin.Context) {
	if _, ok := GetSessionAuthIdentity(c); !ok {
		abortWithWebMessage(c, http.StatusForbidden, "AUTH_SESSION_REQUIRED", common.NewMessage("Sign in required"))
		return
	}
	c.Next()
}
