# 圆我龙珠梦

一款可爱风的原创网页刷级 RPG：在有限的战斗次数里把等级“膨胀”到尽可能高，打败守桥的龙宝，收集六颗宝珠（每颗永久全属性 +15%）。

## 命令

```bash
npm install          # 安装依赖
npm run dev          # 开发服务器 http://localhost:5188
npm test             # 全部测试
npm run sim          # 只跑数值平衡模拟（打印每局等级/宝珠表）
npm run build        # 类型检查 + 打包到 dist/（纯静态，可直接部署）
```

## 结构

| 目录 | 内容 |
| --- | --- |
| `src/core/` | 纯逻辑，不依赖 Phaser：数值公式 `stats.ts`、战斗模拟 `battle.ts`、一局状态 `run.ts`、怪物生成 `encounter.ts`、地图生成 `world.ts`、存档 `save.ts`、全部内容数据 `data.ts` |
| `src/art/` | 像素图用字符网格定义（`templates.ts`），启动时在 `textures.ts` 里画成贴图，没有图片文件 |
| `src/scenes/` | Phaser 场景：Boot → Title → Map ⇄ Battle |
| `src/ui/` | HTML 浮层界面（HUD、加点、结算、确认框） |
| `tests/` | 单元测试 + 机器人跑整局的平衡模拟 |

战斗在开战时就由 `simulateBattle` 一次算完，战斗场景只负责回放事件，所以调数值只需改 `core/` 并跑 `npm run sim`。

## 规则速览

- 每局 30 次战斗：赢 -1，输 -3，打赢龙宝 +2（并打通下一区域的桥）。
- 经验需求为二次方，打赢同级怪大约让等级翻倍。
- 每级 3 个属性点；可以设置战斗后自动按预设分配。
- 装备（`core/items.ts`，30 件）：武器、护甲各 1 格，饰品 2 格；加成都是百分比。商店随时可开，每打败一只龙宝解锁下一档商品。怪物有几率掉装备（幸运越高越容易），龙宝 30% 掉落。吸血和复活不叠加，取最高。
- 每只后面的龙宝比等级显示的更强（`BOSS_ZONE_SCALE`），要靠前几局拿到的宝珠补上差距。
- 金币、装备、等级每局清空；宝珠和最高纪录存于浏览器 localStorage。
