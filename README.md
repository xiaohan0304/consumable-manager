# 实训室耗材领用登记系统

《低代码开发实践》课程 · 项目五（结项作品）

- 在线访问：https://xiaohan0304.github.io/consumable-manager/
- 技术方案：HTML + CSS + JavaScript 前端页面，Supabase 云数据库（PostgreSQL）存储数据，GitHub Pages 静态托管
- 主要功能：耗材库存实时展示、领用申请提交（含库存校验）、领用记录按状态筛选、发放/驳回/删除操作、发放自动扣减库存、撤销发放或删除已发放记录自动退回库存

## 文件说明

| 文件 | 说明 |
| --- | --- |
| index.html | 系统页面（含全部前端逻辑，直接调用 Supabase） |
| supabase-schema.sql | 数据库建表脚本（inventory 库存表、requisitions 领用记录表） |
| server.js | Node.js + Express 接口版后端（本地运行备用） |
| package.json / vercel.json | 本地运行与 Vercel 部署配置 |

## 本地运行

1. 在 Supabase 的 SQL Editor 中执行 supabase-schema.sql
2. 打开 index.html 即可使用（页面内已配置 Supabase 地址与匿名访问密钥）
3. 如需运行接口版后端：npm install && npm start，浏览器访问 http://localhost:3000

作者：王海涵　软件工程（专升本）2601 班
