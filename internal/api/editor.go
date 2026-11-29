package api

import (
	"net/http"
)

type previewReq struct {
	Body string `json:"body"`
}

func (s *Server) previewMarkdown(w http.ResponseWriter, r *http.Request) {
	var req previewReq
	if err := decode(r, &req); err != nil {
		fail(w, http.StatusBadRequest, "请求格式错误")
		return
	}
	if len([]rune(req.Body)) > 20000 {
		fail(w, http.StatusBadRequest, "预览内容不能超过 20000 字")
		return
	}
	ok(w, map[string]string{"html": s.renderBody(req.Body)})
}
