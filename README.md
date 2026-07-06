# Typora Hunyuan-MT Markdown Translator

一个面向 Typora 的本地 Markdown 智能翻译插件，基于 Typora 前端注入脚本、本地 Node.js 服务和远程 Hunyuan-MT / vLLM 模型接口实现。

插件支持在 Typora 中通过快捷键完成 **选中文本翻译、当前段落翻译、全文翻译**，并在服务端完成 Markdown 结构保护、术语词典注入、翻译缓存和中英方向自动识别。

> 本项目是一个非官方 Typora 增强插件，仅用于个人学习与技术文档翻译实验。

---

## Features

- Typora 内部快捷键触发翻译
- 支持选中文本翻译
- 支持当前段落翻译
- 支持全文翻译
- 支持中英翻译方向自动识别
- 支持 Markdown 结构保护
- 支持术语词典
- 支持本地翻译缓存
- 支持 Typora 启动后自动拉起本地翻译服务
- 支持 Toast 状态提示
- 支持远程 Hunyuan-MT / vLLM OpenAI-compatible API

---

## Architecture

```text
Typora
  ↓
typoraTranslatePlugin.js
  ↓ fetch
http://localhost:3000/translate
  ↓
server.js
  ↓ axios
Hunyuan-MT / vLLM API
  ↓
server.js
  ↓
Typora
```

## Keyboard Shortcuts

| Shortcut         | Function     | Direction |
| ---------------- | ------------ | --------- |
| `Ctrl + Alt + T` | 翻译选中文本 | 自动识别  |
| `Ctrl + Alt + P` | 翻译当前段落 | 自动识别  |
| `Ctrl + Alt + D` | 翻译全文     | 自动识别  |

翻译方向自动判断规则：

- 中文内容较多：`Chinese → English`
- 英文内容较多：`English → Chinese`
- 无法判断时：使用 `config.json` 中的默认方向

## Project Structure

```
hunyuan-translate/
├── config.json
├── package.json
├── package-lock.json
├── server.js
├── translate.js
├── markdownProtector.js
├── outputFormatter.js
├── terminology.json
├── terminologyManager.js
├── translationCache.js
├── cache.json
└── node_modules/
```

Typora 注入文件：

```
typoraTranslatePlugin.js
```

该文件需要放入 Typora 的 `resources` 目录中，并在 `window.html` 中引入。

## Requirements

- Windows
- Node.js 18+
- Typora
- 可访问的 Hunyuan-MT / vLLM OpenAI-compatible API

## Installation

### 1. Clone repository

```
git clone https://github.com/your-username/typora-hunyuan-translator.git
cd typora-hunyuan-translator
```

### 2. Install dependencies

```
npm install
```

需要的核心依赖包括：

```
npm install express cors axios clipboardy
```

### 3. Configure `config.json`

在项目根目录创建或修改 `config.json`：

```
{
  "api_url": "http://your-model-server:8000/v1/chat/completions",
  "api_key": "your-api-key",
  "model": "hunyuan-mt-7b",

  "source_language": "Chinese",
  "target_language": "English",

  "translation_directions": {
    "zh_to_en": {
      "source_language": "Chinese",
      "target_language": "English"
    },
    "en_to_zh": {
      "source_language": "English",
      "target_language": "Chinese"
    }
  },

  "auto_detect_direction": true,
  "auto_detect_default_direction": "zh_to_en",

  "timeout": 60000,
  "max_tokens": 2048,
  "temperature": 0.2,

  "output_mode": "replace",
  "preserveMarkdown": true,

  "server_port": 3000,

  "cache_enabled": true,
  "cache_file": "./cache.json"
}
```

## Typora Injection

### 1. Locate Typora resources directory

示例路径：

```
D:\typora\resources
```

### 2. Copy plugin file

将 `typoraTranslatePlugin.js` 复制到 Typora 的 `resources` 目录下：

```
D:\typora\resources\typoraTranslatePlugin.js
```

### 3. Modify `window.html`

打开：

```
D:\typora\resources\window.html
```

在 `</body>` 前加入：

```
<script src="./typoraTranslatePlugin.js"></script>
```

示例：

```
<script src="./typoraTranslatePlugin.js"></script>
</body>
</html>
```

修改前建议备份：

```
window.html.bak
```

------

## Configure Plugin Path

打开 `typoraTranslatePlugin.js`，修改项目路径：

```
const CONFIG = {
  projectDir: "D:\\A_learn\\plugins\\plugin\\hunyuan-translate",

  translateApi: "http://localhost:3000/translate",
  healthApi: "http://localhost:3000/health",

  autoStartServer: true,
  defaultDirection: "auto"
};
```

注意 Windows 路径中的反斜杠需要写成双反斜杠：

```
"D:\\A_learn\\plugins\\plugin\\hunyuan-translate"
```

------

## Usage

### 1. Start Typora

打开 Typora 后，插件会自动检查本地服务：

```
http://localhost:3000/health
```

如果服务未启动，插件会自动在后台执行：

```
npm run server
```

正常情况下，不需要手动启动服务。

### 2. Translate selected text

选中文本，按：

```
Ctrl + Alt + T
```

### 3. Translate current paragraph

将光标放在某个段落中，按：

```
Ctrl + Alt + P
```

### 4. Translate whole document

```
Ctrl + Alt + D
```

插件会弹出确认框，确认后会翻译并替换整个文档。

## Markdown Protection

本项目在翻译前会自动保护 Markdown 中不应被翻译或修改的内容。

支持保护：

| Type              | Example                       |
| ----------------- | ----------------------------- |
| YAML Front Matter | `--- title: xxx ---`          |
| Code Block        | ````js ... ````               |
| Inline Code       | ``POST /api/login``           |
| Math Block        | `$$ ... $$`                   |
| Inline Math       | `$E = mc^2$`                  |
| Image             | `![alt](url)`                 |
| Link URL          | `[text](https://example.com)` |
| Raw URL           | `https://example.com`         |
| HTML Block        | `<div>...</div>`              |
| HTML Tag          | `<br>`                        |
| Table Separator   | `                             |

保护机制：

```
Markdown special content
        ↓
placeholder, e.g. §§MD0§§
        ↓
model translation
        ↓
restore original Markdown content
```

------

## Terminology Dictionary

术语词典文件：

```
terminology.json
```

示例：

```
{
  "智能体": "agent",
  "大模型": "large language model",
  "提示词": "prompt",
  "上下文": "context",
  "工具调用": "tool use",
  "工作流": "workflow",
  "本地服务": "local service",
  "翻译缓存": "translation cache"
}
```

服务端会自动将术语表注入 Prompt，提升技术文档翻译的一致性。

------

## Translation Cache

缓存文件：

```
cache.json
```

缓存 key 基于以下内容生成：

- 原文
- 源语言
- 目标语言
- 模型名称
- 术语词典内容
- Markdown 保护配置

这样可以避免不同翻译方向之间的缓存冲突。

缓存命中时，Typora 会提示：

```
翻译完成（Chinese → English，缓存命中）
```

### Clear cache

可以通过接口清空缓存：

```
curl -X POST http://localhost:3000/cache/clear
```

Windows PowerShell：

```
Invoke-RestMethod `
  -Uri "http://localhost:3000/cache/clear" `
  -Method Post
```

------

## API Endpoints

### `GET /health`

检查本地翻译服务是否运行。

Response:

```
{
  "success": true,
  "message": "Hunyuan Typora Translate Server is running."
}
```

### `POST /translate`

请求翻译。

Request:

```
{
  "text": "调用 `POST /api/login` 完成用户登录。",
  "direction": "auto"
}
```

Response:

```
{
  "success": true,
  "cached": false,
  "direction": "zh_to_en",
  "sourceLanguage": "Chinese",
  "targetLanguage": "English",
  "translatedText": "Call `POST /api/login` to complete user login."
}
```

### `POST /cache/clear`

清空缓存。

Response:

```
{
  "success": true,
  "message": "缓存已清空。"
}
```

------

## Output Modes

在 `config.json` 中配置：

```
"output_mode": "replace"
```

支持两种模式：

| Mode           | Description                |
| -------------- | -------------------------- |
| `replace`      | 用译文替换原文             |
| `append_below` | 保留原文，并在下方追加译文 |

`append_below` 示例：

```
原文内容

---

Translated content
```

------

## Scripts

`package.json` 示例：

```
{
  "name": "typora-hunyuan-translator",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "translate": "node translate.js",
    "server": "node server.js"
  },
  "dependencies": {
    "axios": "^1.7.0",
    "clipboardy": "^4.0.0",
    "cors": "^2.8.5",
    "express": "^4.18.2"
  }
}
```

启动本地服务：

```
npm run server
```

------

## Troubleshooting

#### 1. Typora shows service startup timeout

可能原因：

- `projectDir` 路径错误
- `npm` 命令不可用
- `server.js` 启动报错
- 端口 `3000` 被占用

检查：

```
projectDir: "D:\\A_learn\\plugins\\plugin\\hunyuan-translate"
```

确保该目录下存在：

```
package.json
server.js
config.json
```

#### 2. Failed to fetch

说明 Typora 插件无法访问：

```
http://localhost:3000/translate
```

可以手动启动服务检查：

```
npm run server
```

然后访问：

```
http://localhost:3000/health
```

#### 3. Model API error

检查 `config.json`：

```
"api_url": "http://your-model-server:8000/v1/chat/completions",
"api_key": "your-api-key",
"model": "hunyuan-mt-7b"
```

确认远程模型服务可访问。

#### 4. Markdown format is broken

检查 `markdownProtector.js` 是否正常工作，并确认 Prompt 中包含占位符保护要求。

#### 5. Cache result is outdated

删除：

```
cache.json
```

或者调用：

```
curl -X POST http://localhost:3000/cache/clear
```

------

## Important Notes

- 修改 Typora 安装目录中的 `window.html` 前请务必备份。
- Typora 更新后可能覆盖 `window.html`，需要重新注入脚本。
- 本插件依赖 Typora 内部页面结构，不保证所有 Typora 版本都兼容。
- 全文翻译当前为一次性全文提交，长文档可能出现 token 超限或超时。
- 请不要将真实 `api_key` 提交到公开 GitHub 仓库。

建议将 `config.json` 加入 `.gitignore`，并提供一个 `config.example.json`：

```
config.json
cache.json
node_modules/
```

------

## Roadmap

-  全文分块翻译
-  翻译进度显示
-  外置插件配置文件
-  术语词典热更新
-  清空缓存快捷键
-  日志文件
-  图形化设置面板
-  多模型切换
-  更稳定的 Typora Markdown 源文本读取方式

------

## License

MIT License

------

## Disclaimer

This project is an unofficial Typora enhancement tool. It is intended for personal learning, research, and technical document translation. It is not affiliated with Typora or Tencent Hunyuan.