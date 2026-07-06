import fs from "fs";
import axios from "axios";
import clipboard from "clipboardy";
import fs from "fs";
import axios from "axios";
import clipboard from "clipboardy";
import {
  protectMarkdown,
  restoreMarkdown,
  printPlaceholders
} from "./markdownProtector.js";
import { buildOutputText } from "./outputFormatter.js";

// 1. 读取配置文件
const config = JSON.parse(fs.readFileSync("./config.json", "utf-8"));

// 2. 从剪贴板读取文本
const sourceText = clipboard.readSync();

if (!sourceText || sourceText.trim() === "") {
  console.log("剪贴板为空，请先在 Typora 中复制一段文本。");
  process.exit(1);
}

console.log("读取到剪贴板内容：");
console.log(sourceText);

// 3. 保护 Markdown 特殊结构
const { protectedText, placeholders } = protectMarkdown(sourceText);

printPlaceholders(placeholders);

console.log("\n保护后的 Markdown 内容：");
console.log(protectedText);

// 4. 构造翻译 Prompt
const prompt = `
请将下面的 Markdown 内容从 ${config.source_language} 翻译成 ${config.target_language}。

要求：
1. 只输出翻译结果；
2. 保留 Markdown 格式；
3. 保留标题、列表、表格、链接、图片、引用格式；
4. 不要翻译代码块和行内代码；
5. 不要修改任何形如 __MD_PLACEHOLDER_0__ 的占位符；
6. 不要删除、改写、解释占位符；
7. 不要添加解释。

待翻译内容：
${protectedText}
`;

// 5. 请求 Hunyuan-MT vLLM 接口
async function translate() {
  try {
    console.log("\nAPI URL：", config.api_url);
    console.log("模型名称：", config.model);

    const response = await axios.post(
      config.api_url,
      {
        model: config.model,
        messages: [
          {
            role: "user",
            content: prompt
          }
        ],
        temperature: 0.2,
        max_tokens: 2048
      },
      {
        timeout: config.timeout || 30000,
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${config.api_key}`
        }
      }
    );

    const translatedText = response.data?.choices?.[0]?.message?.content;

    if (!translatedText) {
      console.log("翻译接口返回了结果，但没有找到译文字段：");
      console.log(JSON.stringify(response.data, null, 2));
      process.exit(1);
    }

     // 6. 恢复 Markdown 占位符
    const restoredTranslatedText = restoreMarkdown(
      translatedText.trim(),
      placeholders
    );

    // 7. 根据输出模式生成最终内容
    const finalText = buildOutputText(
      sourceText,
      restoredTranslatedText,
      config.output_mode || "replace"
    );

    // 8. 写回剪贴板
    clipboard.writeSync(finalText);

    console.log("\n翻译完成，结果已写入剪贴板：");
    console.log(finalText);
  } catch (error) {
    console.error("翻译失败：");

    if (error.response) {
      console.error("HTTP 状态码：", error.response.status);
      console.error("后端返回错误：", error.response.data);
    } else if (error.code === "ECONNREFUSED") {
      console.error("连接失败：请确认翻译服务已启动。");
      console.error(`当前接口：${config.api_url}`);
    } else if (error.code === "ECONNABORTED") {
      console.error("请求超时：可以适当调大 config.json 里的 timeout。");
    } else {
      console.error(error.message);
    }

    process.exit(1);
  }
}

translate();