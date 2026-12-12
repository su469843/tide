# 发布前内容守卫（tide_content-guard）

演示 `content.before_publish`：主题或回复写入前检查敏感词与最小长度，命中时返回拒绝原因。

配置示例（后台插件设置）：

```json
{ "bannedWords": "外挂,代练", "minLength": 5 }
```

打包安装：

```bash
./scripts/tide pack examples/plugins/tide_content-guard
```
