# 会员等级增强（tide_member-level）

按「积分 + 主题×10 + 回复×3 + 签到×5」计算等级，默认六级：新芽 / 涟漪 / 潮汐 / 深流 / 远洋 / 灯塔。

接口（挂在 `/api/plugins/tide_member-level`）：

| 方法 | 路径 | 说明 |
| --- | --- | --- |
| GET | `/level` | 当前用户等级、进度与统计 |
| GET | `/level/{userId}` | 指定用户等级 |
| GET | `/top?limit=10` | 成员榜（按积分） |

配置示例（后台插件设置）：

```json
{
  "thresholds": "0,100,500,1500,4000,10000",
  "titles": "新芽,涟漪,潮汐,深流,远洋,灯塔"
}
```

依赖宿主能力 `tide.members.get` / `tide.members.top`（权限 `user.read`），需要 Tide 0.22.0 及以上。
