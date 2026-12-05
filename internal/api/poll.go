package api

import (
	"errors"
	"net/http"
	"strings"
	"time"

	"gorm.io/gorm"

	"github.com/hk0/tide/internal/store"
)

type pollRequest struct {
	Question string   `json:"question"`
	Options  []string `json:"options"`
	Multiple bool     `json:"multiple"`
}

func normalizePollRequest(req *pollRequest) (string, []string, error) {
	if req == nil {
		return "", nil, errors.New("投票内容为空")
	}
	question := trim(req.Question)
	if n := len([]rune(question)); n < 2 || n > 200 {
		return "", nil, errors.New("投票问题需为 2-200 字")
	}
	seen := map[string]bool{}
	options := make([]string, 0, len(req.Options))
	for _, raw := range req.Options {
		text := trim(raw)
		if text == "" {
			continue
		}
		if n := len([]rune(text)); n > 100 {
			return "", nil, errors.New("投票选项不能超过 100 字")
		}
		key := strings.ToLower(text)
		if seen[key] {
			continue
		}
		seen[key] = true
		options = append(options, text)
	}
	if len(options) < 2 || len(options) > 10 {
		return "", nil, errors.New("投票选项需为 2-10 个")
	}
	return question, options, nil
}

func createPollForTopic(db *gorm.DB, topicID uint, req *pollRequest) (*store.Poll, error) {
	question, options, err := normalizePollRequest(req)
	if err != nil {
		return nil, err
	}
	poll := store.Poll{TopicID: topicID, Question: question, Multiple: req.Multiple}
	if err := db.Transaction(func(tx *gorm.DB) error {
		if err := tx.Create(&poll).Error; err != nil {
			return err
		}
		for i, text := range options {
			option := store.PollOption{PollID: poll.ID, Text: text, Position: i}
			if err := tx.Create(&option).Error; err != nil {
				return err
			}
		}
		return nil
	}); err != nil {
		return nil, err
	}
	return loadPoll(db, topicID, 0)
}

func loadPoll(db *gorm.DB, topicID, userID uint) (*store.Poll, error) {
	var poll store.Poll
	result := db.Where("topic_id = ?", topicID).Limit(1).Find(&poll)
	if result.Error != nil {
		return nil, result.Error
	}
	if result.RowsAffected == 0 {
		return nil, gorm.ErrRecordNotFound
	}
	if err := db.Where("poll_id = ?", poll.ID).Order("position asc, id asc").Find(&poll.Options).Error; err != nil {
		return nil, err
	}
	type countRow struct {
		OptionID uint
		Total    int
	}
	var rows []countRow
	db.Model(&store.PollVote{}).Select("option_id, count(*) as total").Where("poll_id = ?", poll.ID).Group("option_id").Scan(&rows)
	counts := make(map[uint]int, len(rows))
	for _, row := range rows {
		counts[row.OptionID] = row.Total
	}
	for i := range poll.Options {
		poll.Options[i].Votes = counts[poll.Options[i].ID]
	}
	var voters int64
	db.Model(&store.PollVote{}).Where("poll_id = ?", poll.ID).Distinct("user_id").Count(&voters)
	poll.TotalVotes = int(voters)
	if userID != 0 {
		db.Model(&store.PollVote{}).Where("poll_id = ? AND user_id = ?", poll.ID, userID).Pluck("option_id", &poll.MyVotes)
	}
	return &poll, nil
}

type votePollReq struct {
	OptionIDs []uint `json:"optionIds"`
}

func (s *Server) votePoll(w http.ResponseWriter, r *http.Request) {
	u := currentUser(r)
	id, valid := topicIDParam(r)
	if !valid {
		fail(w, http.StatusBadRequest, "无效的主题编号")
		return
	}
	var req votePollReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	db := s.DB()
	if db == nil {
		fail(w, http.StatusServiceUnavailable, "站点尚未安装")
		return
	}
	var topic store.Topic
	if err := db.First(&topic, id).Error; err != nil || topic.Deleted {
		fail(w, http.StatusNotFound, "主题不存在")
		return
	}
	var poll store.Poll
	if err := db.Where("topic_id = ?", topic.ID).First(&poll).Error; err != nil {
		fail(w, http.StatusNotFound, "该主题没有投票")
		return
	}
	if poll.ClosesAt != nil && time.Now().After(*poll.ClosesAt) {
		fail(w, http.StatusBadRequest, "投票已结束")
		return
	}
	var options []store.PollOption
	db.Where("poll_id = ?", poll.ID).Find(&options)
	validOptions := make(map[uint]bool, len(options))
	for _, option := range options {
		validOptions[option.ID] = true
	}
	ids := make([]uint, 0, len(req.OptionIDs))
	seen := map[uint]bool{}
	for _, optionID := range req.OptionIDs {
		if !validOptions[optionID] || seen[optionID] {
			continue
		}
		seen[optionID] = true
		ids = append(ids, optionID)
	}
	if len(ids) == 0 {
		fail(w, http.StatusBadRequest, "请选择投票选项")
		return
	}
	if !poll.Multiple && len(ids) != 1 {
		fail(w, http.StatusBadRequest, "该投票仅可选择一个选项")
		return
	}
	err := db.Transaction(func(tx *gorm.DB) error {
		if !poll.Multiple {
			if err := tx.Where("poll_id = ? AND user_id = ?", poll.ID, u.ID).Delete(&store.PollVote{}).Error; err != nil {
				return err
			}
		}
		for _, optionID := range ids {
			var existing int64
			tx.Model(&store.PollVote{}).Where("poll_id = ? AND option_id = ? AND user_id = ?", poll.ID, optionID, u.ID).Count(&existing)
			if existing > 0 {
				continue
			}
			if err := tx.Create(&store.PollVote{PollID: poll.ID, OptionID: optionID, UserID: u.ID, CreatedAt: time.Now()}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		fail(w, http.StatusInternalServerError, "投票失败")
		return
	}
	updated, err := loadPoll(db, topic.ID, u.ID)
	if err != nil {
		fail(w, http.StatusInternalServerError, "投票失败")
		return
	}
	ok(w, updated)
}
