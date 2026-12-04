package model

import (
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/glebarez/sqlite"
	"github.com/stretchr/testify/assert"
	"github.com/stretchr/testify/require"
	"gorm.io/driver/mysql"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/schema"
)

func TestDashboardCacheHitRate(t *testing.T) {
	for _, dialect := range []string{"sqlite", "mysql", "postgres"} {
		t.Run(dialect, func(t *testing.T) {
			testDashboardCacheHitRate(t, dialect)
		})
	}
}

func testDashboardCacheHitRate(t *testing.T, dialect string) {
	t.Helper()
	var driver gorm.Dialector
	switch dialect {
	case "sqlite":
		driver = sqlite.Open(":memory:")
	case "mysql":
		dsn := os.Getenv("TEST_MYSQL_DSN")
		if dsn == "" {
			t.Skip("TEST_MYSQL_DSN is not configured")
		}
		driver = mysql.Open(dsn)
	case "postgres":
		dsn := os.Getenv("TEST_POSTGRES_DSN")
		if dsn == "" {
			t.Skip("TEST_POSTGRES_DSN is not configured")
		}
		driver = postgres.Open(dsn)
	}
	db, err := gorm.Open(driver, &gorm.Config{NamingStrategy: schema.NamingStrategy{
		TablePrefix: fmt.Sprintf("cache_hit_%x_", time.Now().UnixNano()),
	}})
	require.NoError(t, err)
	sqlDB, err := db.DB()
	require.NoError(t, err)
	sqlDB.SetMaxOpenConns(1)
	t.Cleanup(func() { assert.NoError(t, sqlDB.Close()) })
	versionSQL := "SELECT version()"
	if dialect == "sqlite" {
		versionSQL = "SELECT sqlite_version()"
	}
	var version string
	require.NoError(t, db.Raw(versionSQL).Scan(&version).Error)
	t.Logf("database version: %s", version)

	prev := LOG_DB
	LOG_DB = db
	t.Cleanup(func() { LOG_DB = prev })
	t.Cleanup(func() { assert.NoError(t, db.Migrator().DropTable(&Log{})) })
	require.NoError(t, db.AutoMigrate(&Log{}))

	logs := []Log{
		// The first request has 100 input and 100 output tokens, but 75% hit rate.
		{Type: LogTypeConsume, CreatedAt: 100, Username: "alice", UserId: 1, PromptTokens: 100, CompletionTokens: 100, Other: `{"cache_tokens":75,"cache_write_tokens":10}`},
		// Claude input = 15 + 5 + 5, selecting the split (not sum plus total) on a legacy log.
		{Type: LogTypeConsume, CreatedAt: 200, Username: "bob", UserId: 2, PromptTokens: 15, Other: `{"claude":true,"cache_tokens":5,"cache_creation_tokens":4,"cache_creation_tokens_5m":2,"cache_creation_tokens_1h":3}`},
		// Ignore invalid or unavailable samples rather than treating them as misses.
		{Type: LogTypeConsume, CreatedAt: 150, Username: "alice", UserId: 1, PromptTokens: 1000, Other: `{}`},
		{Type: LogTypeConsume, CreatedAt: 150, Username: "alice", UserId: 1, PromptTokens: 1000, Other: `{"cache_tokens":null}`},
		{Type: LogTypeConsume, CreatedAt: 150, Username: "alice", UserId: 1, PromptTokens: 1000, Other: `{"cache_tokens":0,"admin_info":{"usage_billing_path":"local"}}`},
		{Type: LogTypeConsume, CreatedAt: 150, Username: "alice", UserId: 1, PromptTokens: 1000, Other: `{"cache_tokens":1001}`},
		{Type: LogTypeConsume, CreatedAt: 150, Username: "alice", UserId: 1, PromptTokens: 1000, Other: `{"cache_tokens":-5}`},
		{Type: LogTypeConsume, CreatedAt: 150, Username: "alice", UserId: 1, PromptTokens: 1000, Other: `{"cache_tokens":"invalid"}`},
		{Type: LogTypeError, CreatedAt: 150, Username: "alice", UserId: 1, PromptTokens: 1000, Other: `{"cache_tokens":0}`},
		{Type: LogTypeConsume, CreatedAt: 300, PromptTokens: 100, Other: `{"cache_tokens":0}`},
		{Type: LogTypeConsume, CreatedAt: 400, PromptTokens: 30, Other: `{"usage_semantic":"anthropic","input_tokens_total":100,"cache_tokens":60,"cache_write_tokens":40}`},
		{Type: LogTypeConsume, CreatedAt: 500, PromptTokens: 60, Other: `{"usage_semantic":"openai","claude":true,"cache_tokens":30,"cache_write_tokens":10}`},
		{Type: LogTypeConsume, CreatedAt: 600, Other: `{"usage_semantic":"anthropic","cache_tokens":90,"cache_write_tokens":10,"cache_creation_tokens":40}`},
	}
	require.NoError(t, db.Create(&logs).Error)

	alice, bob, missing := 1, 2, 3
	for _, tc := range []struct {
		name       string
		start, end int64
		username   string
		userID     *int
		rate       float64
	}{
		{name: "token weighted, inclusive endpoints", start: 100, end: 200, rate: 64},
		{name: "admin exact username filter", start: 100, end: 200, username: "alice", rate: 75},
		{name: "username percent is not a wildcard", start: 100, end: 200, username: "al%", rate: -1},
		{name: "only user's data", start: 100, end: 200, userID: &bob, rate: 20},
		{name: "self query ignores username", start: 100, end: 200, username: "bob", userID: &alice, rate: 75},
		{name: "user with no logs", start: 100, end: 200, userID: &missing, rate: -1},
		{name: "no usable data", start: 101, end: 199, rate: -1},
		{name: "known miss", start: 300, end: 300, rate: 0},
		{name: "use normalized input total", start: 400, end: 400, rate: 60},
		{name: "explicit semantic wins over format flag", start: 500, end: 500, rate: 50},
		{name: "all inputs cached or written with no uncached inputs", start: 600, end: 600, rate: 90},
	} {
		t.Run(tc.name, func(t *testing.T) {
			rate, err := GetCacheHitRate(t.Context(), tc.start, tc.end, tc.username, tc.userID)
			require.NoError(t, err)
			if tc.rate < 0 {
				assert.Nil(t, rate)
				return
			}
			require.NotNil(t, rate)
			assert.InDelta(t, tc.rate, *rate, 0.000001)
		})
	}
}
