# 新人礼包（tide_welcome-pack）

演示三个事件钩子与受控发币：

- `user.registered`：注册送币（默认 50）
- `post.after_create`：首条回复奖励（默认 20）
- `checkin.after`：连续签到每 7 天奖励（默认 5）

配置示例：

```json
{ "registerCoins": 50, "firstPostCoins": 20, "checkinBonus": 5, "checkinEvery": 7 }
```

宿主对 `tide.grantCoins` 有硬上限：单次 1000、每个插件每天 5000，并写审计日志；额度用完只会记插件日志，不会影响注册/发帖/签到。
