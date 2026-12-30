# Handoff — `bounce-grid`（反彈陣列）

- **目前版本**：`v001`（首發本機已提交，**待 GH 發布員建倉、啟用 Pages 與上架 `webApps`**）
- **產品定位**：極簡懷舊小遊戲系列 **#07（反射型：極簡打磚塊致敬）** —— 精準擋板落點角度控制、雙框裝甲磚（2 HP）、十字爆破磚（非遞迴 BFS 3×3 連環引爆）、掉落道具（W 寬板 / M 三連球 / P 穿甲球）、無盡／每日種子、GEO／LCD 雙主題、18 語系與完全離線可用。
- **測試矩陣**：[tools/test-profile.json](../tools/test-profile.json)（`status: confirmed`）。

## 驗收與評審紀錄

| 檢查項目 | 結果 | 備註 |
|---|---|---|
| `node --test tools/state-test.mjs` | **PASS (3/3)** | 每日磚陣確定性、擋板邊緣銳角反彈、相鄰雙爆破磚 BFS 安全連環引爆 |
| `node --test tools/verify.mjs` | **PASS (20/20)** | 18 語系、離線單檔、SW 同步、目錄譯名、控件綁定全綠 |
| `test-profile.mjs --require-confirmed` | **PASS** | 9/9 主力環境確認 |
| `stability-lint.mjs . --strict` | **PASS** | `0 error(s), 0 warn(s)` |
| `stability-smoke.mjs .` | **PASS (8/8)** | 全關卡通過 |
| **獨立唯讀評審團 2.1（Round 2）** | **93 / 100 PASS** | 0 P0 / 0 P1；首輪修畢爆破陣列 BFS（P0）與橫向遮罩貼齊場地（P1）後複驗達 93 |

## 公開目錄 1 行介紹草稿

- **zh-TW**：極簡幾何與復古 LCD 雙主題打磚塊，支援邊緣控角、3×3 連環爆破磚、三連球／寬板／穿甲道具與每日磚陣。
- **en**：Minimalist geometric & retro LCD brick breaker with precision paddle angles, 3×3 blast bricks, W/M/P perks, and daily walls.
