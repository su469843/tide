package api

import (
	"testing"

	"github.com/hk0/tide/internal/store"
)

func TestFTSSearchFindsChinese(t *testing.T) {
	_, db, _ := newTestServer(t)
	EnsureFTS(db)

	topics := []store.Topic{
		{Title: "关于钓鱼装备的选择", RawBody: "今天聊聊路亚竿和鱼线的搭配技巧", CategoryID: 1, UserID: 1},
		{Title: "Go 语言入门", RawBody: "这是一篇关于 golang 并发编程的教程", CategoryID: 1, UserID: 1},
		{Title: " unrelated", RawBody: "nothing relevant here", CategoryID: 1, UserID: 1},
	}
	for i := range topics {
		if err := db.Create(&topics[i]).Error; err != nil {
			t.Fatalf("create topic: %v", err)
		}
		ftsIndex(db, topics[i].ID, topics[i].Title, topics[i].RawBody)
	}

	cases := map[string]int{
		"钓鱼":     1,
		"路亚":     1,
		"golang": 1,
		"并发":     1,
		"不存在xyz": 0,
	}
	for q, want := range cases {
		ids := ftsSearchIDs(db, q)
		if ids == nil {
			t.Fatalf("ftsSearchIDs(%q) returned nil (FTS unavailable?)", q)
		}
		if len(ids) != want {
			t.Fatalf("ftsSearchIDs(%q) = %d ids, want %d", q, len(ids), want)
		}
	}
}

func TestFTSDeleteRemovesFromIndex(t *testing.T) {
	_, db, _ := newTestServer(t)
	EnsureFTS(db)
	topic := store.Topic{Title: "独特的螃蟹食谱", RawBody: "清蒸大闸蟹步骤", CategoryID: 1, UserID: 1}
	db.Create(&topic)
	ftsIndex(db, topic.ID, topic.Title, topic.RawBody)
	if ids := ftsSearchIDs(db, "螃蟹"); len(ids) != 1 {
		t.Fatalf("expected 1 hit before delete, got %d", len(ids))
	}
	ftsDelete(db, topic.ID)
	if ids := ftsSearchIDs(db, "螃蟹"); len(ids) != 0 {
		t.Fatalf("expected 0 hit after delete, got %d", len(ids))
	}
}

func TestFTSBackfill(t *testing.T) {
	_, db, _ := newTestServer(t)
	// create topics BEFORE EnsureFTS so backfill picks them up
	topic := store.Topic{Title: "回填测试", RawBody: "这是回填的索引内容", CategoryID: 1, UserID: 1}
	db.Create(&topic)
	EnsureFTS(db)
	if ids := ftsSearchIDs(db, "回填"); len(ids) != 1 {
		t.Fatalf("backfill should index existing topics, got %d hits", len(ids))
	}
}
