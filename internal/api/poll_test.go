package api

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/go-chi/chi/v5"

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

func voteAs(t *testing.T, s *Server, topicID, userID uint, optionIDs ...uint) store.Poll {
	t.Helper()
	body, _ := json.Marshal(votePollReq{OptionIDs: optionIDs})
	req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/topics/%d/poll/vote", topicID), strings.NewReader(string(body)))
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", fmt.Sprint(topicID))
	ctx := context.WithValue(req.Context(), chi.RouteCtxKey, rctx)
	ctx = context.WithValue(ctx, ctxUserKey, &store.User{ID: userID})
	req = req.WithContext(ctx)
	rec := httptest.NewRecorder()
	s.votePoll(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("vote status = %d: %s", rec.Code, rec.Body.String())
	}
	var payload struct {
		Data store.Poll `json:"data"`
	}
	if err := json.Unmarshal(rec.Body.Bytes(), &payload); err != nil {
		t.Fatalf("decode vote: %v", err)
	}
	return payload.Data
}

func TestVotePollSingleChoiceReplacesVote(t *testing.T) {
	s, db, _ := newTestServer(t)
	topic := store.Topic{Title: "poll topic", UserID: 1, CategoryID: 1}
	if err := db.Create(&topic).Error; err != nil {
		t.Fatalf("create topic: %v", err)
	}
	poll, err := createPollForTopic(db, topic.ID, &pollRequest{Question: "选一个", Options: []string{"甲", "乙"}})
	if err != nil {
		t.Fatalf("create poll: %v", err)
	}
	first, second := poll.Options[0].ID, poll.Options[1].ID

	got := voteAs(t, s, topic.ID, 1, first)
	if !containsID(got.MyVotes, first) || got.TotalVotes != 1 {
		t.Fatalf("first vote: my=%v total=%d", got.MyVotes, got.TotalVotes)
	}
	got = voteAs(t, s, topic.ID, 1, second)
	if !containsID(got.MyVotes, second) || containsID(got.MyVotes, first) {
		t.Fatalf("re-vote should replace: my=%v", got.MyVotes)
	}
	if got.TotalVotes != 1 {
		t.Fatalf("total votes = %d", got.TotalVotes)
	}
	for _, option := range got.Options {
		if option.ID == first && option.Votes != 0 {
			t.Fatalf("old option votes = %d", option.Votes)
		}
		if option.ID == second && option.Votes != 1 {
			t.Fatalf("new option votes = %d", option.Votes)
		}
	}

	got = voteAs(t, s, topic.ID, 2, first)
	if got.TotalVotes != 2 {
		t.Fatalf("total after second user = %d", got.TotalVotes)
	}
}

func TestVotePollRejectsMultipleWhenSingle(t *testing.T) {
	s, db, _ := newTestServer(t)
	topic := store.Topic{Title: "poll topic", UserID: 1, CategoryID: 1}
	if err := db.Create(&topic).Error; err != nil {
		t.Fatalf("create topic: %v", err)
	}
	poll, err := createPollForTopic(db, topic.ID, &pollRequest{Question: "选一个", Options: []string{"甲", "乙"}})
	if err != nil {
		t.Fatalf("create poll: %v", err)
	}
	body := `{"optionIds":[` + fmt.Sprint(poll.Options[0].ID) + `,` + fmt.Sprint(poll.Options[1].ID) + `]}`
	req := httptest.NewRequest(http.MethodPost, fmt.Sprintf("/topics/%d/poll/vote", topic.ID), strings.NewReader(body))
	rctx := chi.NewRouteContext()
	rctx.URLParams.Add("id", fmt.Sprint(topic.ID))
	ctx := context.WithValue(req.Context(), chi.RouteCtxKey, rctx)
	ctx = context.WithValue(ctx, ctxUserKey, &store.User{ID: 1})
	rec := httptest.NewRecorder()
	s.votePoll(rec, req.WithContext(ctx))
	if rec.Code != http.StatusBadRequest {
		t.Fatalf("status = %d", rec.Code)
	}
}

func containsID(ids []uint, want uint) bool {
	for _, id := range ids {
		if id == want {
			return true
		}
	}
	return false
}
