package router

import (
	"net/http"
	"net/http/httptest"
	"os"
	"strings"
	"sync"
	"testing"

	"github.com/QuantumNous/new-api/common"
	"github.com/QuantumNous/new-api/constant"
	"github.com/QuantumNous/new-api/i18n"
	"github.com/QuantumNous/new-api/middleware"
	"github.com/QuantumNous/new-api/model"
	relaycommon "github.com/QuantumNous/new-api/relay/common"
	"github.com/QuantumNous/new-api/service"
	"github.com/QuantumNous/new-api/setting"
	"github.com/QuantumNous/new-api/setting/operation_setting"
	"github.com/QuantumNous/new-api/setting/ratio_setting"
	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/gorm"
)

func TestCanvasDatabaseMatrix(t *testing.T) {
	gin.SetMode(gin.TestMode)
	require.NoError(t, i18n.Init())
	for _, tc := range []struct{ name, dsn string }{
		{"sqlite", ""}, {"mysql", os.Getenv("TEST_MYSQL_DSN")}, {"postgres", os.Getenv("TEST_POSTGRES_DSN")},
	} {
		t.Run(tc.name, func(t *testing.T) {
			if tc.name != "sqlite" && tc.dsn == "" {
				t.Skip("dedicated test DSN not configured")
			}
			t.Setenv("SQL_DSN", tc.dsn)
			t.Setenv("LOG_SQL_DSN", "")
			previousDB, previousLogDB := model.DB, model.LOG_DB
			previousMainType, previousLogType := common.MainDatabaseType(), common.LogDatabaseType()
			path, master, redis, memory := common.SQLitePath, common.IsMasterNode, common.RedisEnabled, common.MemoryCacheEnabled
			usableGroups, ratios := setting.UserUsableGroups2JSONString(), ratio_setting.GroupRatio2JSONString()
			common.SQLitePath = t.TempDir() + "/canvas.db"
			common.IsMasterNode, common.RedisEnabled, common.MemoryCacheEnabled = false, false, false
			t.Cleanup(func() {
				model.DB, model.LOG_DB = previousDB, previousLogDB
				common.SetDatabaseTypes(previousMainType, previousLogType)
				common.SQLitePath, common.IsMasterNode, common.RedisEnabled, common.MemoryCacheEnabled = path, master, redis, memory
				assert.NoError(t, setting.UpdateUserUsableGroupsByJSONString(usableGroups))
				assert.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(ratios))
			})
			require.NoError(t, model.InitDB())
			db := model.DB
			sqlDB, err := db.DB()
			require.NoError(t, err)
			t.Cleanup(func() { assert.NoError(t, sqlDB.Close()) })
			logDB, err := gorm.Open(sqlite.Open(t.TempDir()+"/canvas-audit.db"), &gorm.Config{})
			require.NoError(t, err)
			logSQL, err := logDB.DB()
			require.NoError(t, err)
			t.Cleanup(func() { assert.NoError(t, logSQL.Close()) })
			model.LOG_DB = logDB
			common.SetLogDatabaseType(common.DatabaseTypeSQLite)
			require.NoError(t, logDB.AutoMigrate(&model.AuditLog{}))
			require.NoError(t, db.AutoMigrate(&model.User{}, &model.Token{}, &model.UserSession{}, &model.UserAccessToken{}, &model.Channel{}, &model.Ability{}, &model.Model{}, &model.Option{}))

			versionSQL := "SELECT version()"
			if tc.name == "sqlite" {
				versionSQL = "SELECT sqlite_version()"
			}
			var version string
			require.NoError(t, db.Raw(versionSQL).Scan(&version).Error)
			t.Logf("database version: %s", version)
			require.NoError(t, setting.UpdateUserUsableGroupsByJSONString(`{"default":"Default","studio":"Studio","创作":"创作"}`))
			require.NoError(t, ratio_setting.UpdateGroupRatioByJSONString(`{"default":1,"studio":2,"创作":1,"private":1}`))

			user := model.User{Username: "canvas-user", AffCode: "canvas-user", Role: common.RoleCommonUser, Group: "default", Status: common.UserStatusEnabled}
			other := model.User{Username: "canvas-other", AffCode: "canvas-other", Role: common.RoleCommonUser, Group: "default", Status: common.UserStatusEnabled}
			require.NoError(t, db.Create(&user).Error)
			require.NoError(t, db.Create(&other).Error)
			t.Cleanup(func() {
				ids := []int{user.Id, other.Id}
				for _, record := range []any{&model.Token{}, &model.UserSession{}, &model.UserAccessToken{}} {
					assert.NoError(t, db.Unscoped().Where("user_id IN ?", ids).Delete(record).Error)
				}
				assert.NoError(t, db.Unscoped().Delete(&model.User{}, ids).Error)
			})
			bundle, err := service.CreateLoginSession(user.Id, "test", "127.0.0.1", "canvas-test")
			require.NoError(t, err)
			ordinary := model.Token{UserId: user.Id, Name: "Infinite Canvas", Key: "ordinarycanvastest", Group: "default", UnlimitedQuota: true}
			require.NoError(t, db.Create(&ordinary).Error)
			pat := "nap_" + strings.Repeat("a", 43)
			personal := model.UserAccessToken{Name: "test", TokenHash: model.AccessTokenFingerprint(pat), TokenHint: model.AccessTokenHint(pat)}
			require.NoError(t, personal.SetScopes([]string{"api_key:write", "api_key:reveal"}))
			require.NoError(t, model.CreateUserAccessToken(user.Id, &personal, service.AccessTokenMaxPerUser))

			imageMapping := `{"image-alias":"gemini-3.1-flash-image"}`
			for _, fixture := range []struct {
				group       string
				channelType int
				models      string
				mapping     *string
			}{
				{"default", constant.ChannelTypeSora, "canvas-shared", nil},
				{"studio", constant.ChannelTypeOpenAI, "canvas-shared,[W]gemini-nano-banana-2-image,[W]gemini-pro-image,gemini-4-neon,image-alias", &imageMapping},
				{"private", constant.ChannelTypeOpenAI, "canvas-shared", nil},
				{"studio", constant.ChannelTypeGemini, "gemini-3.1-flash-image,imagen-4.0-generate-001", nil},
			} {
				channel := model.Channel{Type: fixture.channelType, Name: "canvas-test-" + fixture.group, Group: fixture.group, Models: fixture.models, ModelMapping: fixture.mapping, Key: "unused", Status: common.ChannelStatusEnabled}
				require.NoError(t, db.Create(&channel).Error)
				for name := range strings.SplitSeq(fixture.models, ",") {
					require.NoError(t, db.Create(&model.Ability{Group: fixture.group, ChannelId: channel.Id, Model: name, Enabled: true}).Error)
				}
				t.Cleanup(func() {
					assert.NoError(t, db.Where("channel_id = ?", channel.Id).Delete(&model.Ability{}).Error)
					assert.NoError(t, db.Delete(&channel).Error)
				})
			}

			engine := gin.New()
			SetApiRouter(engine)
			relayEcho := func(c *gin.Context) {
				info := relaycommon.GenRelayInfoOpenAIAudio(c, nil)
				c.String(http.StatusOK, "%s/%s", info.UsingGroup, info.TokenGroup)
			}
			engine.POST("/v1/images/generations", middleware.TokenAuth(), relayEcho)
			engine.POST("/v1/embeddings", middleware.TokenAuth(), relayEcho)
			engine.POST("/v1/chat/completions", middleware.TokenAuth(), middleware.Distribute(), relayEcho)
			request := func(method, path, credential, group string) *httptest.ResponseRecorder {
				req := httptest.NewRequest(method, path, strings.NewReader(`{"model":"canvas-shared"}`))
				req.Header.Set("Content-Type", "application/json")
				if credential != "" {
					req.Header.Set("Authorization", "Bearer "+credential)
				}
				if group != "" {
					req.Header.Set("X-Canvas-Group", group)
				}
				res := httptest.NewRecorder()
				engine.ServeHTTP(res, req)
				return res
			}
			const tokenPath = "/api/canvas/token"
			assert.Equal(t, http.StatusUnauthorized, request(http.MethodPost, tokenPath, "", "").Code)
			assert.Equal(t, http.StatusForbidden, request(http.MethodPost, tokenPath, pat, "").Code)
			catalog := request(http.MethodGet, "/api/canvas/models", bundle.AccessToken, "")
			require.Equal(t, http.StatusOK, catalog.Code, catalog.Body.String())
			assert.JSONEq(t, `{"success":true,"message":"","data":[
				{"model":"[W]gemini-nano-banana-2-image","group":"studio","kind":"image"},
				{"model":"[W]gemini-pro-image","group":"studio","kind":"image"},
				{"model":"image-alias","group":"studio","kind":"image"},
				{"model":"imagen-4.0-generate-001","group":"studio","kind":"image"},
				{"model":"canvas-shared","group":"studio","kind":"text"},
				{"model":"gemini-4-neon","group":"studio","kind":"text"},
				{"model":"canvas-shared","group":"default","kind":"video"}
			]}`, catalog.Body.String())

			var results [4]*httptest.ResponseRecorder
			var concurrent sync.WaitGroup
			for i := range results {
				concurrent.Go(func() { results[i] = request(http.MethodPost, tokenPath, bundle.AccessToken, "") })
			}
			concurrent.Wait()
			keyFrom := func(response *httptest.ResponseRecorder) string {
				require.Equal(t, http.StatusOK, response.Code, response.Body.String())
				assert.Contains(t, response.Header().Get("Cache-Control"), "no-store")
				var data struct {
					Data struct {
						Key string `json:"key"`
					} `json:"data"`
				}
				require.NoError(t, common.Unmarshal(response.Body.Bytes(), &data))
				require.True(t, strings.HasPrefix(data.Data.Key, "sk-"+model.CanvasTokenPrefix))
				return data.Data.Key
			}
			key := keyFrom(results[0])
			for _, result := range results[1:] {
				assert.Equal(t, key, keyFrom(result))
			}
			otherToken, _, err := model.EnsureCanvasToken(other.Id)
			require.NoError(t, err)
			assert.NotEqual(t, strings.TrimPrefix(key, "sk-"), otherToken.Key)
			var count int64
			require.NoError(t, db.Model(&model.Token{}).Where("user_id = ?", user.Id).Count(&count).Error)
			assert.EqualValues(t, 2, count)

			for _, route := range []struct {
				path, credential, group, selected string
				status                            int
			}{
				{"/v1/chat/completions", key, "studio", "studio", http.StatusOK},
				{"/v1/images/generations", key, "default", "default", http.StatusOK},
				{"/v1/images/generations", key, "%E5%88%9B%E4%BD%9C", "创作", http.StatusOK},
				{"/v1/images/generations", key, "private", "", http.StatusForbidden},
				{"/v1/images/generations", key, "", "", http.StatusForbidden},
				{"/v1/images/generations", key + "-1", "default", "", http.StatusForbidden},
				{"/v1/embeddings", key, "default", "", http.StatusForbidden},
				{"/v1/images/generations", ordinary.Key, "studio", "default", http.StatusOK},
			} {
				res := request(http.MethodPost, route.path, route.credential, route.group)
				assert.Equal(t, route.status, res.Code, res.Body.String())
				if route.selected != "" {
					assert.Equal(t, route.selected+"/"+route.selected, res.Body.String())
				}
			}

			canvasToken, err := model.GetTokenByKey(strings.TrimPrefix(key, "sk-"), true)
			require.NoError(t, err)
			canvasToken.Name = "renamed"
			canvasToken.Group = "default"
			require.NoError(t, canvasToken.Update())
			assert.Equal(t, key, keyFrom(request(http.MethodPost, tokenPath, bundle.AccessToken, "")))
			assert.Equal(t, http.StatusForbidden, request(http.MethodPost, "/v1/images/generations", key, "studio").Code)
			canvasToken.Status = common.TokenStatusDisabled
			require.NoError(t, canvasToken.Update())
			assert.Equal(t, http.StatusConflict, request(http.MethodPost, tokenPath, bundle.AccessToken, "").Code)
			assert.Equal(t, http.StatusUnauthorized, request(http.MethodPost, "/v1/images/generations", key, "default").Code)
			canvasToken.Status, canvasToken.ExpiredTime = common.TokenStatusEnabled, common.GetTimestamp()-1
			require.NoError(t, canvasToken.Update())
			assert.Equal(t, http.StatusConflict, request(http.MethodPost, tokenPath, bundle.AccessToken, "").Code)
			assert.Equal(t, http.StatusUnauthorized, request(http.MethodPost, "/v1/images/generations", key, "default").Code)

			require.NoError(t, canvasToken.Delete())
			max := operation_setting.GetMaxUserTokens()
			operation_setting.GetTokenSetting().MaxUserTokens = 1
			_, _, err = model.EnsureCanvasToken(user.Id)
			operation_setting.GetTokenSetting().MaxUserTokens = max
			assert.ErrorIs(t, err, model.ErrCanvasTokenLimit)
			newKey := keyFrom(request(http.MethodPost, tokenPath, bundle.AccessToken, ""))
			assert.NotEqual(t, key, newKey)
			assert.Equal(t, http.StatusUnauthorized, request(http.MethodPost, "/v1/images/generations", key, "default").Code)
			assert.Equal(t, http.StatusOK, request(http.MethodPost, "/v1/images/generations", newKey, "default").Code)

			_, err = model.RevokeUserSession(user.Id, bundle.Session.SID, "test")
			require.NoError(t, err)
			assert.Equal(t, http.StatusUnauthorized, request(http.MethodPost, tokenPath, bundle.AccessToken, "").Code)
			var audit []model.AuditLog
			require.NoError(t, logDB.Where("action = ?", "token.canvas_access").Find(&audit).Error)
			assert.NotEmpty(t, audit)
			serialized, err := common.Marshal(audit)
			require.NoError(t, err)
			assert.NotContains(t, string(serialized), strings.TrimPrefix(key, "sk-"))
			assert.NotContains(t, string(serialized), strings.TrimPrefix(newKey, "sk-"))
		})
	}
}
