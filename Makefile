GO ?= go
# Official plugins (image, mail template, WHOIS, music) now ship as runtime JS
# bundles under plugins/; builds only need core + the JS plugin runtime.
TAGS ?=
BIN ?= tide
LDFLAGS ?= -s -w

.PHONY: all build build-official web test vet fmt fmt-check check api-routes staticcheck clean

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
staticcheck:
	@command -v staticcheck >/dev/null || { echo "未安装 staticcheck：go install honnef.co/go/tools/cmd/staticcheck@latest"; exit 1; }
	staticcheck -tags tidehub ./...

fmt-check:
	@out=$$(gofmt -l .); if [ -n "$$out" ]; then echo "这些文件需要 gofmt："; echo "$$out"; exit 1; fi

# 重新生成 docs/API_ROUTES.md（路由有增删时跑）
api-routes:
	$(GO) test ./internal/api -run TestAPIRoutesDoc -args -update-api-routes

# 前后端统一校验：格式 + 静态检查 + 测试 + 前端类型检查
check: fmt-check
	$(MAKE) vet
	$(MAKE) test
	cd webui && npx tsc -b

clean:
	$(GO) clean
