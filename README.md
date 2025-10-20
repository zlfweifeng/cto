# 九州论坛 (Jiuzhou Forum)

现代简约风格的游戏论坛网站，支持发帖、评论、个人中心、资料设置等核心论坛功能。

## 功能特性

- 账号注册、登录、退出
- 发帖、编辑、删除
- 评论、删除
- 个人中心：查看帖子、最近评论
- 个人资料设置：头像、昵称、简介、修改密码
- 现代简约 UI（纯 CSS，暗色风格）
- SQLite 本地数据库，开箱即用

## 快速开始

1. 安装依赖

```bash
npm install
```

2. 启动服务

```bash
npm start
```

浏览器访问 http://localhost:3000 即可。

> 默认使用本地文件数据库 `data.sqlite`，首次启动会自动创建表。

## 项目结构

```
.
├── server.js          # 应用入口（Express）
├── db.js              # 数据库初始化与辅助方法（SQLite3）
├── views/             # EJS 视图模板
│   ├── index.ejs
│   ├── login.ejs
│   ├── register.ejs
│   ├── new_post.ejs
│   ├── edit_post.ejs
│   ├── post_show.ejs
│   ├── profile.ejs
│   └── settings.ejs
├── views/partials/    # 公共片段（导航、基础布局）
│   ├── base_start.ejs
│   ├── base_end.ejs
│   └── header.ejs
├── public/            # 静态资源（CSS）
│   └── styles.css
├── package.json
└── .gitignore
```

## 环境变量（可选）

- `PORT`：服务端口，默认 `3000`
- `SESSION_SECRET`：Session 密钥

## 许可

MIT
