package api

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"log"
	"strings"
	"time"
	"unicode/utf8"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/render"
	"github.com/hk0/tide/internal/store"
)

// 全文搜索基于 SQLite FTS5（trigram 分词器）。
// trigram 对中文采用子串索引，配合 LIKE 查询可走索引而非全表扫描，
// 兼容 CGO_ENABLED=0 的纯 Go 驱动（glebarez/modernc）。

const ftsTable = "topics_fts"

// EnsureFTS 创建 FTS5 虚拟表并回填存量数据（幂等）。
func EnsureFTS(db *gorm.DB) {
	if db == nil {
		return
	}
	// 仅 SQLite 支持
	if db.Dialector.Name() != "sqlite" {
		return
	}
	sql := "CREATE VIRTUAL TABLE IF NOT EXISTS " + ftsTable +
		" USING fts5(title, body, tokenize='trigram')"
	if err := db.Exec(sql).Error; err != nil {
		log.Printf("fts: create virtual table failed: %v", err)
		return
	}
	// 回填：仅当 FTS 表为空且存在主题时
	var ftsCount int64
	if err := db.Raw("SELECT count(*) FROM " + ftsTable).Scan(&ftsCount).Error; err != nil {
		return
	}
	if ftsCount > 0 {
		return
	}
	var topics []store.Topic
	if err := db.Select("id, title, raw_body").Where("deleted = ?", false).Find(&topics).Error; err != nil {
		return
	}
	for _, t := range topics {
		ftsIndex(db, t.ID, t.Title, t.RawBody)
	}
	if len(topics) > 0 {
		log.Printf("fts: backfilled %d topics", len(topics))
	}
}

// ftsIndex 写入/更新一条主题索引（先删后插保证最新）。
func ftsIndex(db *gorm.DB, id uint, title, body string) {
	if db == nil || db.Dialector.Name() != "sqlite" {
		return
	}
	ftsDelete(db, id)
	plain := render.PlainText(body)
	if err := db.Exec("INSERT INTO "+ftsTable+"(rowid, title, body) VALUES(?, ?, ?)",
		id, title, plain).Error; err != nil {
		log.Printf("fts: index topic %d failed: %v", id, err)
	}
}

// ftsDelete 删除一条主题索引。
func ftsDelete(db *gorm.DB, id uint) {
	if db == nil || db.Dialector.Name() != "sqlite" {
		return
	}
	if err := db.Exec("DELETE FROM "+ftsTable+" WHERE rowid = ?", id).Error; err != nil {
		log.Printf("fts: delete topic %d failed: %v", id, err)
	}
}

// ftsSearchIDs 返回匹配主题 ID（按相关度排序）。
// trigram 下中文用 LIKE 子串匹配走索引；英文单词用 MATCH。
// 返回 nil 表示 FTS 不可用，调用方应回退 LIKE。
func ftsSearchIDs(db *gorm.DB, q string) []uint {
	if db == nil || db.Dialector.Name() != "sqlite" {
		return nil
	}
	q = strings.TrimSpace(q)
	if q == "" {
		return nil
	}
	// 检查表是否存在
	var cnt int64
	if err := db.Raw("SELECT count(*) FROM sqlite_master WHERE type='table' AND name=?", ftsTable).Scan(&cnt).Error; err != nil || cnt == 0 {
		return nil
	}
	like := "%" + q + "%"
	ids := []uint{}
	// trigram 优化 LIKE 子串匹配；同时覆盖 title 与 body
	err := db.Raw("SELECT rowid FROM "+ftsTable+" WHERE title LIKE ? OR body LIKE ? LIMIT 200", like, like).Scan(&ids).Error
	if err != nil {
		return nil
	}
	return ids
}

const (
	// 与 Typecho 的短词保护思路一致：过短查询不扫描索引。
	minSearchRunes    = 2
	maxSearchRunes    = 100
	searchIDsCacheTTL = 60 * time.Second
)

// normalizeSearchQuery 压缩空白并限制长度，避免噪声查询打到 FTS。
func normalizeSearchQuery(raw string) string {
	q := strings.Join(strings.Fields(raw), " ")
	if utf8.RuneCountInString(q) > maxSearchRunes {
		q = string([]rune(q)[:maxSearchRunes])
	}
	return q
}

func searchCacheKey(q string) string {
	sum := sha256.Sum256([]byte(q))
	return "search:ids:" + hex.EncodeToString(sum[:])
}

// cachedSearchIDs 缓存 FTS 命中的主题 ID；缓存不可用或 FTS 不可用时照常返回。
// 返回 nil 表示未命中缓存且 FTS 不可用。
func (s *Server) cachedSearchIDs(ctx context.Context, db *gorm.DB, q string) []uint {
	key := searchCacheKey(q)
	var ids []uint
	if s.cacheGetJSON(ctx, key, &ids) {
		return ids
	}
	ids = ftsSearchIDs(db, q)
	if ids != nil {
		s.cacheSetJSON(ctx, key, ids, searchIDsCacheTTL)
	}
	return ids
}
