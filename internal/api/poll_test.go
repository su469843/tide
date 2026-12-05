package api

import (
	"testing"

	"github.com/hk0/tide/internal/store"
)

func TestCreatePollAndLoadVotes(t *testing.T) {
	_, db, _ := newTestServer(t)
	topic := store.Topic{Title: "poll topic", UserID: 1, CategoryID: 1}
	if err := db.Create(&topic).Error; err != nil {
		t.Fatalf("create topic: %v", err)
	}

	poll, err := createPollForTopic(db, topic.ID, &pollRequest{
		Question: "  最喜欢哪个功能？ ",
		Options:  []string{" 代码高亮 ", "A", "a", ""},
	})
	if err != nil {
		t.Fatalf("create poll: %v", err)
	}
	if poll.Question != "最喜欢哪个功能？" {
		t.Fatalf("question = %q", poll.Question)
	}
	if len(poll.Options) != 2 {
		t.Fatalf("options = %d: %+v", len(poll.Options), poll.Options)
	}

	first, second := poll.Options[0].ID, poll.Options[1].ID
	for _, vote := range []store.PollVote{
		{PollID: poll.ID, OptionID: first, UserID: 1},
		{PollID: poll.ID, OptionID: first, UserID: 2},
		{PollID: poll.ID, OptionID: second, UserID: 3},
	} {
		if err := db.Create(&vote).Error; err != nil {
			t.Fatalf("create vote: %v", err)
		}
	}

	loaded, err := loadPoll(db, topic.ID, 1)
	if err != nil {
		t.Fatalf("load poll: %v", err)
	}
	if loaded.TotalVotes != 3 {
		t.Fatalf("total votes = %d", loaded.TotalVotes)
	}
	if loaded.Options[0].Votes != 2 || loaded.Options[1].Votes != 1 {
		t.Fatalf("option votes = %d/%d", loaded.Options[0].Votes, loaded.Options[1].Votes)
	}
	if len(loaded.MyVotes) != 1 || loaded.MyVotes[0] != first {
		t.Fatalf("my votes = %v", loaded.MyVotes)
	}
}

func TestCreatePollRejectsInvalidOptions(t *testing.T) {
	_, db, _ := newTestServer(t)
	topic := store.Topic{Title: "poll topic", UserID: 1, CategoryID: 1}
	if err := db.Create(&topic).Error; err != nil {
		t.Fatalf("create topic: %v", err)
	}
	cases := []*pollRequest{
		{Question: "Q", Options: []string{"a", "b"}},
		{Question: "问题", Options: []string{"only one"}},
		{Question: "问题", Options: []string{"same", "SAME"}},
	}
	for i, req := range cases {
		if _, err := createPollForTopic(db, topic.ID, req); err == nil {
			t.Fatalf("case %d should fail: %+v", i, req)
		}
	}
}
