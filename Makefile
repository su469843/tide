GO ?= go
# Standard builds stay lean: only core + JS plugin runtime.
# Legacy compiled plugins (music, whois, mail template, image optimize) require
# the opt-in `official` tag via `make build-official`.
TAGS ?=
BIN ?= tide
LDFLAGS ?= -s -w

.PHONY: all build build-official web test vet fmt check clean

all: web build

build:
	$(GO) build $(if $(TAGS),-tags $(TAGS),) -trimpath -ldflags "$(LDFLAGS)" -o $(BIN) .

build-official:
	$(MAKE) build TAGS=official

web:
	cd webui && npm install && npm run build

test:
	$(GO) test $(if $(TAGS),-tags $(TAGS),) ./...

vet:
	$(GO) vet $(if $(TAGS),-tags $(TAGS),) ./...

fmt:
	gofmt -w $$(find . -name '*.go' -not -path './webui/*')

# 前后端统一校验：Go 静态检查 + 测试 + 前端类型检查
check:
	$(GO) vet $(if $(TAGS),-tags $(TAGS),) ./...
	$(GO) test $(if $(TAGS),-tags $(TAGS),) ./...
	cd webui && npx tsc -b

clean:
	$(GO) clean
